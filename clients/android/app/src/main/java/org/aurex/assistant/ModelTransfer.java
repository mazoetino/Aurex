package org.aurex.assistant;

import java.io.*;
import java.net.HttpURLConnection;
import java.security.MessageDigest;
import java.util.regex.*;
import java.util.function.*;

/** Called on the serial model worker. Only verified files become visible to inference. */
final class ModelTransfer {
    interface Source { HttpURLConnection open() throws IOException; }
    static class RestartRequired extends IOException {}
    static class StorageFull extends IOException {}
    static class Paused extends IOException {}
    private static final long LIMIT = 560_000_000L;
    private static final Pattern RANGE = Pattern.compile("bytes ([0-9]+)-([0-9]+)/([0-9]+)");

    static void fetch(Source source, File part, File model, String sha,
                      BooleanSupplier pause, LongConsumer progress) throws Exception {
        long start = part.length();
        if (start > LIMIT) throw new RestartRequired();
        if (pause.getAsBoolean()) throw new Paused();
        // Android may have killed the process after the last byte but before rename.
        if (start > 0 && verified(part, sha)) {
            publish(part, model);
            return;
        }
        HttpURLConnection c = source.open();
        try {
            c.setConnectTimeout(20000);
            c.setReadTimeout(45000);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (start > 0) c.setRequestProperty("Range", "bytes=" + start + "-");
            int code = c.getResponseCode();
            long length = c.getContentLengthLong();
            long total = length;
            long end = length;
            if (code == 206) {
                Matcher range = RANGE.matcher(String.valueOf(c.getHeaderField("Content-Range")));
                if (!range.matches() || Long.parseLong(range.group(1)) != start)
                    throw new RestartRequired();
                end = Math.addExact(Long.parseLong(range.group(2)), 1);
                total = Long.parseLong(range.group(3));
                if (end <= start || end > total || (length >= 0 && length != end - start))
                    throw new RestartRequired();
            } else if (code == 416 || (code == 200 && start > 0)) {
                throw new RestartRequired();
            } else if (code != 200) {
                throw new IOException("HTTP " + code);
            }
            if (total > LIMIT || total == 0) throw new IOException("Unexpected model size");
            if (total > 0 && part.getParentFile().getUsableSpace() < total - start + 8_000_000L)
                throw new StorageFull();
            long count = start;
            try (InputStream in = c.getInputStream();
                 OutputStream out = new FileOutputStream(part, start > 0)) {
                byte[] bytes = new byte[131072];
                while (true) {
                    if (pause.getAsBoolean()) throw new Paused();
                    int n = in.read(bytes);
                    if (n == -1) break;
                    if (count + n > LIMIT || (end >= 0 && count + n > end))
                        throw new IOException("Response too large");
                    out.write(bytes, 0, n);
                    if (count / 1000000 != (count + n) / 1000000) progress.accept(count + n);
                    count += n;
                }
            }
            if (total >= 0 && count != total) throw new EOFException();
            progress.accept(-1);
            if (!verified(part, sha)) {
                if (total < 0) throw new EOFException();
                throw new SecurityException("Invalid model hash");
            }
            publish(part, model);
        } finally {
            c.disconnect();
        }
    }

    private static void publish(File part, File model) throws IOException {
        if (!part.renameTo(model)) throw new IOException("Cannot save verified file");
    }

    private static boolean verified(File part, String sha) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(part)) {
            byte[] bytes = new byte[131072];
            int n;
            while ((n = in.read(bytes)) != -1) digest.update(bytes, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return sha.contentEquals(hex);
    }
}
