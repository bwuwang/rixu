package app.rixu.workspace;

import java.io.IOException;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.util.Locale;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocketFactory;

/** Additional constraints for a user-entered endpoint. Presets retain their fixed URLs. */
final class PublicModelEndpoint extends SSLSocketFactory {
    private final SSLSocketFactory tls = HttpsURLConnection.getDefaultSSLSocketFactory();

    static String normalize(String value) {
        String raw = value.trim();
        if (raw.length() > 512 || !raw.matches("[!-~]+") || raw.matches(".*[?#@%].*")) {
            throw new IllegalArgumentException();
        }
        URI uri = URI.create(raw);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null ||
                uri.getPort() == 0 || uri.getPort() > 65535 || uri.getRawUserInfo() != null) {
            throw new IllegalArgumentException();
        }
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if ((!host.contains(".") && !host.startsWith("[")) || host.endsWith(".")
                || host.matches(".*\\.(localhost|local|internal|home|lan)")) throw new IllegalArgumentException();
        String path = uri.normalize().getRawPath().replaceAll("/+$", "")
                .replaceFirst("/(chat/completions|models)$", "").replaceAll("/+$", "");
        return "https://" + host + (uri.getPort() > 0 && uri.getPort() != 443 ? ":" + uri.getPort() : "") + path;
    }

    static boolean isPublic(InetAddress address) {
        byte[] bytes = address.getAddress();
        int a = bytes[0] & 255, b = bytes[1] & 255, c = bytes[2] & 255;
        if (bytes.length == 16) {
            int prefix = a * 256 + b;
            return a >= 32 && a < 64 && !(prefix == 0x2001 && (c < 2 || c == 13 && (bytes[3] & 255) == 184))
                    && prefix != 0x2002 && !(prefix == 0x3fff && c < 16);
        }
        return a > 0 && a < 224 && a != 10 && a != 127 &&
                !(a == 100 && b >= 64 && b < 128) && !(a == 169 && b == 254) &&
                !(a == 172 && b >= 16 && b < 32) &&
                !(a == 192 && (b == 168 || b == 0 && (c == 0 || c == 2) || b == 88 && c == 99)) &&
                !(a == 198 && (b == 18 || b == 19 || b == 51 && c == 100)) &&
                !(a == 203 && b == 0 && c == 113);
    }

    private static void check(InetAddress address) throws IOException {
        if (address == null || !isPublic(address)) throw new IOException("Public endpoint required");
    }

    static HttpsURLConnection open(URL url) throws IOException {
        for (InetAddress address : InetAddress.getAllByName(url.getHost())) check(address);
        HttpsURLConnection request = (HttpsURLConnection) url.openConnection(Proxy.NO_PROXY);
        request.setSSLSocketFactory(new PublicModelEndpoint());
        return request;
    }

    // Check the actual peer as well, before the TLS handshake and Authorization header.
    @Override public Socket createSocket(Socket socket, String host, int port, boolean close) throws IOException {
        check(socket.getInetAddress());
        return tls.createSocket(socket, host, port, close);
    }

    @Override public String[] getDefaultCipherSuites() { return tls.getDefaultCipherSuites(); }
    @Override public String[] getSupportedCipherSuites() { return tls.getSupportedCipherSuites(); }
    @Override public Socket createSocket(String host, int port) throws IOException { throw new IOException(); }
    @Override public Socket createSocket(String host, int port, InetAddress local, int localPort) throws IOException { throw new IOException(); }
    @Override public Socket createSocket(InetAddress host, int port) throws IOException { throw new IOException(); }
    @Override public Socket createSocket(InetAddress host, int port, InetAddress local, int localPort) throws IOException { throw new IOException(); }
}
