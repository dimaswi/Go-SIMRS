package middleware

import (
	"compress/gzip"
	"io"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

var gzipWriterPool = sync.Pool{
	New: func() interface{} {
		w, _ := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
		return w
	},
}

type gzipResponseWriter struct {
	gin.ResponseWriter
	writer    *gzip.Writer
	wroteBody bool
}

func (g *gzipResponseWriter) Write(data []byte) (int, error) {
	if !g.wroteBody {
		g.wroteBody = true
		g.Header().Set("Content-Encoding", "gzip")
		g.Header().Add("Vary", "Accept-Encoding")
		g.Header().Del("Content-Length")
	}
	return g.writer.Write(data)
}

func (g *gzipResponseWriter) WriteString(s string) (int, error) {
	if !g.wroteBody {
		g.wroteBody = true
		g.Header().Set("Content-Encoding", "gzip")
		g.Header().Add("Vary", "Accept-Encoding")
		g.Header().Del("Content-Length")
	}
	return g.writer.Write([]byte(s))
}

// GzipMiddleware compresses JSON/text API responses while skipping SSE streams and binary endpoints (PDF/uploads).
func GzipMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !strings.Contains(c.GetHeader("Accept-Encoding"), "gzip") {
			c.Next()
			return
		}
		path := c.Request.URL.Path
		if c.GetHeader("Upgrade") != "" ||
			strings.Contains(c.GetHeader("Accept"), "text/event-stream") ||
			strings.HasPrefix(path, "/uploads") ||
			strings.HasPrefix(path, "/api/print") ||
			strings.Contains(path, "/notifications/stream") ||
			strings.Contains(path, "/relay/poll") {
			c.Next()
			return
		}

		gz := gzipWriterPool.Get().(*gzip.Writer)
		gz.Reset(c.Writer)

		gw := &gzipResponseWriter{ResponseWriter: c.Writer, writer: gz}
		c.Writer = gw

		defer func() {
			if gw.wroteBody {
				_ = gz.Close()
			}
			gz.Reset(io.Discard)
			gzipWriterPool.Put(gz)
		}()

		c.Next()
	}
}
