package audio

import (
	"net/netip"
	"net/url"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

var hostName = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$`)

const cifs = "x-file-cifs://"

// Convert filenames as literal bytes. URL parsing the input would change
// names containing %, +, # and & before the speaker opened the file.
func shareURI(path string) (string, bool) {
	path = strings.ReplaceAll(path, "\\", "/")
	if !strings.HasPrefix(path, "//") || len(path) > 8192 || !utf8.ValidString(path) {
		return "", false
	}
	host, rest, found := strings.Cut(path[2:], "/")
	if !found || !strings.Contains(rest, "/") || len(host) > 253 || !hostName.MatchString(host) || strings.Contains(host, "..") {
		return "", false
	}
	if strings.Trim(host, "0123456789.") == "" {
		addr, err := netip.ParseAddr(host)
		if err != nil || !addr.IsPrivate() {
			return "", false
		}
	}
	for _, part := range strings.Split(rest, "/") {
		switch strings.TrimSpace(part) {
		case "", ".", "..":
			return "", false
		}
		if strings.ContainsAny(part, ":?") || strings.IndexFunc(part, unicode.IsControl) >= 0 {
			return "", false
		}
	}
	const hex = "0123456789ABCDEF"
	var b strings.Builder
	b.WriteString(cifs + host + "/")
	for i := 0; i < len(rest); i++ {
		ch := rest[i]
		if ch >= 'a' && ch <= 'z' || ch >= 'A' && ch <= 'Z' || ch >= '0' && ch <= '9' || strings.IndexByte("/-_.~", ch) >= 0 {
			b.WriteByte(ch)
		} else {
			b.WriteByte('%')
			b.WriteByte(hex[ch>>4])
			b.WriteByte(hex[ch&15])
		}
	}
	return b.String(), b.Len() <= 8192
}

// The result is only used for a catalogue lookup, never a filesystem open.
func sharePath(uri string) (string, bool) {
	if len(uri) > 8192 || len(uri) <= len(cifs) || !strings.EqualFold(uri[:len(cifs)], cifs) || strings.ContainsAny(uri, "?#") {
		return "", false
	}
	path, err := url.PathUnescape(uri[len(cifs):])
	if err != nil {
		return "", false
	}
	unc := "//" + path
	_, ok := shareURI(unc)
	return unc, ok
}
