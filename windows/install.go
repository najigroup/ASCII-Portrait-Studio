// The installer owns two files and two ordinary file:// shortcuts. It never
// runs a command, modifies machine settings or recursively removes a folder.
package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
)

const appName = "Glyph ASCII Portrait Studio"

type layout struct {
	dir, page, stamp string
	shortcuts        []string
}

func paths(local, desktop, programs string) layout {
	dir := filepath.Join(local, "Programs", appName)
	return layout{
		dir: dir, page: filepath.Join(dir, "index.html"), stamp: filepath.Join(dir, "glyph.sha256"),
		shortcuts: []string{filepath.Join(desktop, appName+".url"), filepath.Join(programs, appName+".url")},
	}
}

func shortcut(target string) []byte {
	path := filepath.ToSlash(target)
	if path[0] != '/' {
		path = "/" + path
	}
	u := url.URL{Scheme: "file", Path: path}
	return []byte("[InternetShortcut]\r\nURL=" + u.String() + "\r\n")
}

func stamp(html []byte) []byte {
	return []byte(fmt.Sprintf("Glyph v1 %x\n", sha256.Sum256(html)))
}

// Refuse symlinks, directories and unreasonable lengths before reading a file.
func read(path string, limit int64) ([]byte, error) {
	info, err := os.Lstat(path)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() || info.Size() > limit {
		return nil, fmt.Errorf("Unexpected file at %s", path)
	}
	return os.ReadFile(path)
}

func (p layout) current() ([]byte, error) {
	info, err := os.Lstat(p.dir)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("Expected a local application folder at %s", p.dir)
	}
	html, err := read(p.page, 64<<20)
	if err != nil {
		return nil, err
	}
	hash, err := read(p.stamp, 128)
	if err != nil {
		return nil, err
	}
	if html == nil && hash == nil {
		return nil, nil
	}
	if len(html) == 0 || !bytes.Equal(hash, stamp(html)) {
		return nil, fmt.Errorf("A file was changed or is missing. Please check the files in %s before running setup again.", p.dir)
	}
	return html, nil
}

// Use exclusive creation for a new file, and stage a replacement beside
// an existing managed file before renaming it into place.
func write(path string, data []byte, replace bool) error {
	var f *os.File
	var err error
	if replace {
		f, err = os.CreateTemp(filepath.Dir(path), "glyph-*.tmp")
	} else {
		f, err = os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	}
	if err != nil {
		return err
	}
	_, err = f.Write(data)
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err == nil && replace {
		err = os.Rename(f.Name(), path)
	}
	if err != nil {
		os.Remove(f.Name())
	}
	return err
}

func (p layout) install(html []byte) (err error) {
	old, err := p.current()
	if err != nil {
		return err
	}
	link := shortcut(p.page)
	var created []string
	defer func() {
		if err != nil {
			for _, name := range created {
				os.Remove(name)
			}
		}
	}()
	for _, name := range p.shortcuts {
		b, e := read(name, 8192)
		if e != nil {
			return e
		}
		if b != nil {
			if !bytes.Equal(b, link) {
				return fmt.Errorf("Another shortcut already exists at %s. Choose a different name for that shortcut first.", name)
			}
			continue
		}
		if e = write(name, link, false); e != nil {
			return e
		}
		created = append(created, name)
	}
	if err = os.MkdirAll(p.dir, 0700); err != nil {
		return err
	}
	if err = write(p.page, html, old != nil); err != nil {
		return err
	}
	if err = write(p.stamp, stamp(html), old != nil); err != nil {
		if old == nil {
			os.Remove(p.page)
		} else if restore := write(p.page, old, true); restore != nil {
			return fmt.Errorf("Could not restore the previous file at %s. %w", p.page, restore)
		}
	}
	return err
}

func (p layout) remove() error {
	html, err := p.current()
	if err != nil || html == nil {
		return err
	}
	link := shortcut(p.page)
	for _, name := range p.shortcuts {
		// If the shortcut is missing or now points elsewhere, leave it alone.
		if b, err := read(name, 8192); err == nil && bytes.Equal(b, link) {
			if err = os.Remove(name); err != nil {
				return err
			}
		}
	}
	if err := os.Remove(p.page); err != nil {
		return err
	}
	if err := os.Remove(p.stamp); err != nil {
		if restore := write(p.page, html, false); restore != nil {
			return fmt.Errorf("Could not restore %s. %w", p.page, restore)
		}
		return err
	}
	os.Remove(p.dir) // Only succeeds when empty.
	return nil
}

// Windows message styles and button IDs. An unexpected or dismissed dialog
// always cancels the operation. Only the explicit maintenance dialog can
// reach the removal confirmation, whose default button is Cancel.
const (
	okCancel      = 1
	yesNoCancel   = 3
	info          = 0x40
	warning       = 0x30
	failure       = 0x10
	secondDefault = 0x100
	thirdDefault  = 0x200
	ok            = 1
	yes           = 6
	no            = 7
)

func manage(p layout, html []byte, version string, prompt func(string, uintptr) uintptr) error {
	prev, err := p.current()
	if err != nil {
		return err
	}
	if prev == nil {
		if prompt("Install Glyph for your Windows account?\n\n"+p.dir+"\n\nSetup will add a shortcut to your desktop and Start menu. Glyph runs offline in your browser.", info|okCancel) != ok {
			return nil
		}
	} else {
		switch prompt("Glyph is installed in\n"+p.dir+"\n\nYes   Update or repair with version "+version+"\nNo   Go to the uninstall confirmation\nCancel   Leave this copy unchanged", info|yesNoCancel|thirdDefault) {
		case yes:
		case no:
			if prompt("Remove the installed editor and its shortcuts? Saved projects and browser data will be kept.", warning|okCancel|secondDefault) != ok {
				return nil
			}
			if err := p.remove(); err != nil {
				return err
			}
			prompt("Glyph was removed.", info)
			return nil
		default:
			return nil
		}
	}
	if err := p.install(html); err != nil {
		return err
	}
	prompt("Glyph is ready. Open it from your desktop or Start menu.\n\nTo update or uninstall it, run this setup file again.", info)
	return nil
}
