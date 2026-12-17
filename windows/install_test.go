package main

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func destinations(t *testing.T) layout {
	t.Helper()
	root := t.TempDir()
	desktop := filepath.Join(root, "دسکتاپ #1 & friends")
	menu := filepath.Join(root, "Start Menu")
	for _, name := range []string{desktop, menu} {
		if err := os.Mkdir(name, 0700); err != nil {
			t.Fatal(err)
		}
	}
	return paths(filepath.Join(root, "تست 100% #"), desktop, menu)
}

func verify(t *testing.T, name string, value []byte) {
	t.Helper()
	got, err := os.ReadFile(name)
	if err != nil || !bytes.Equal(got, value) {
		t.Fatalf("Unexpected contents in %s, error %v", name, err)
	}
}

func missing(t *testing.T, name string) {
	t.Helper()
	if _, err := os.Lstat(name); !os.IsNotExist(err) {
		t.Fatalf("Expected %q not to exist", name)
	}
}

func TestLifecycle(t *testing.T) {
	p := destinations(t)
	page := []byte("<html>نسخه ۱</html>")
	if err := p.install(page); err != nil {
		t.Fatal(err)
	}
	link := shortcut(p.page)
	for _, token := range []string{"URL=file:///", "%23", "%20", "%25", "%D8", ".html\r\n"} {
		if !bytes.Contains(link, []byte(token)) {
			t.Errorf("Missing %q in %s", token, link)
		}
	}
	for _, name := range p.shortcuts {
		verify(t, name, link)
	}
	if err := os.Remove(p.shortcuts[0]); err != nil {
		t.Fatal(err)
	}
	newPage := []byte("<html>نسخه ۲</html>")
	if err := p.install(newPage); err != nil {
		t.Fatal(err)
	}
	verify(t, p.page, newPage)
	for _, name := range p.shortcuts {
		verify(t, name, link)
	}
	userFile := filepath.Join(p.dir, "project.glyph.json")
	if err := os.WriteFile(userFile, page, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p.shortcuts[1], []byte("my shortcut"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := p.remove(); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{p.page, p.stamp, p.shortcuts[0]} {
		missing(t, name)
	}
	verify(t, p.shortcuts[1], []byte("my shortcut"))
	verify(t, userFile, page)
}

func TestCollisionAndRollback(t *testing.T) {
	p := destinations(t)
	if err := os.WriteFile(p.shortcuts[1], []byte("original"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := p.install([]byte("editor")); err == nil {
		t.Fatal("Overwrote an unrelated shortcut")
	}
	missing(t, p.shortcuts[0])
	missing(t, p.page)
	verify(t, p.shortcuts[1], []byte("original"))
}

func TestEditedApp(t *testing.T) {
	p := destinations(t)
	if err := p.install([]byte("editor")); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p.page, []byte("my copy"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := p.install([]byte("next")); err == nil {
		t.Fatal("Replaced manually edited page")
	}
	if err := p.remove(); err == nil {
		t.Fatal("Removed manually edited page")
	}
	verify(t, p.page, []byte("my copy"))
}

func TestRedirectedApp(t *testing.T) {
	p := destinations(t)
	if err := os.MkdirAll(filepath.Dir(p.dir), 0700); err != nil {
		t.Fatal(err)
	}
	target := t.TempDir()
	if err := os.Symlink(target, p.dir); err != nil {
		t.Skip("Symlink creation unavailable")
	}
	if err := p.install([]byte("editor")); err == nil {
		t.Fatal("Installed into another folder")
	}
	missing(t, filepath.Join(target, "index.html"))
}

func TestMaintenanceConsent(t *testing.T) {
	p := destinations(t)
	before, after := []byte("first"), []byte("second")
	answer := func(buttons ...uintptr) func(string, uintptr) uintptr {
		return func(message string, style uintptr) uintptr {
			if style&warning == warning && style&secondDefault == 0 {
				t.Fatal("Uninstall confirmation must default to Cancel")
			}
			if len(buttons) == 0 {
				t.Fatalf("Unexpected message %q", message)
			}
			result := buttons[0]
			buttons = buttons[1:]
			return result
		}
	}
	// Unexpected responses to the first prompt cannot enter maintenance.
	if err := manage(p, before, "1", answer(no)); err != nil {
		t.Fatal(err)
	}
	missing(t, p.page)
	if err := manage(p, before, "1", answer(ok, ok)); err != nil {
		t.Fatal(err)
	}
	const cancel = 2
	for _, replies := range [][]uintptr{{cancel}, {0}, {no, cancel}, {no, 0}} {
		if err := manage(p, after, "2", answer(replies...)); err != nil {
			t.Fatal(err)
		}
		verify(t, p.page, before)
	}
	if err := manage(p, after, "2", answer(yes, ok)); err != nil {
		t.Fatal(err)
	}
	verify(t, p.page, after)
	if err := manage(p, after, "2", answer(no, ok, ok)); err != nil {
		t.Fatal(err)
	}
	missing(t, p.dir)
	for _, link := range p.shortcuts {
		missing(t, link)
	}
}
