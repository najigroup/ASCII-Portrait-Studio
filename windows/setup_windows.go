// Native per-user setup for Windows x64. No shell scripts or runtime downloads.
package main

import (
	_ "embed"
	"fmt"
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

//go:embed index.html
var html []byte

var version string

var (
	messageBox = syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
	getFolder  = syscall.NewLazyDLL("shell32.dll").NewProc("SHGetFolderPathW")
)

const (
	desktop   = 0x10 // CSIDL_DESKTOPDIRECTORY
	localData = 0x1c // CSIDL_LOCAL_APPDATA
	programs  = 0x02 // CSIDL_PROGRAMS
)

func prompt(message string, flags uintptr) uintptr {
	title, _ := syscall.UTF16PtrFromString(appName + " " + version)
	text, _ := syscall.UTF16PtrFromString(message)
	result, _, _ := messageBox.Call(0, uintptr(unsafe.Pointer(text)), uintptr(unsafe.Pointer(title)), flags)
	return result
}

// Ask Windows for the user's actual locations, including a moved desktop.
func folder(id uintptr) (string, error) {
	var buf [260]uint16
	result, _, _ := getFolder.Call(0, id, 0, 0, uintptr(unsafe.Pointer(&buf[0])))
	path := syscall.UTF16ToString(buf[:])
	if result != 0 || !filepath.IsAbs(path) || len(filepath.VolumeName(path)) != 2 {
		return "", fmt.Errorf("A required local Windows folder is unavailable. You can still open the standalone index.html directly.")
	}
	return path, nil
}

func setup() error {
	data, err := folder(localData)
	if err != nil {
		return err
	}
	desk, err := folder(desktop)
	if err != nil {
		return err
	}
	menu, err := folder(programs)
	if err != nil {
		return err
	}
	return manage(paths(data, desk, menu), html, version, prompt)
}

func main() {
	if err := setup(); err != nil {
		prompt("Setup could not finish.\n\n"+err.Error(), failure)
		os.Exit(1)
	}
}
