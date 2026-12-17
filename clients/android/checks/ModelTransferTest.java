package org.aurex.assistant;

import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.util.concurrent.atomic.AtomicInteger;

public class ModelTransferTest {
    static final String SHA = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    static class Response extends HttpURLConnection {
        String body, range;
        long size;
        Response(int code, String body, long size, String range) {
            super(null);
            responseCode = code;
            this.body = body;
            this.size = size;
            this.range = range;
        }
        public void disconnect() {}
        public void connect() {}
        public boolean usingProxy() { return false; }
        public int getResponseCode() { return responseCode; }
        public long getContentLengthLong() { return size; }
        public String getHeaderField(String name) { return range; }
        public InputStream getInputStream() { return new ByteArrayInputStream(body.getBytes()); }
    }
    static File part, model;
    static void fails(Response r, Class<?> error, String saved) throws Exception {
        try {
            ModelTransfer.fetch(() -> r, part, model, SHA, () -> false, n -> {});
            throw new AssertionError("Unexpected success");
        } catch (Exception e) {
            if (!error.isInstance(e)) throw e;
            if (model.exists() || !Files.readString(part.toPath()).equals(saved)) throw new AssertionError();
        }
    }
    public static void main(String[] args) throws Exception {
        File dir = Files.createTempDirectory("transfer").toFile();
        part = new File(dir, "part");
        model = new File(dir, "model");
        fails(new Response(200,"a",3,null), EOFException.class,"a");
        fails(new Response(200,"abc",3,null), ModelTransfer.RestartRequired.class,"a");
        fails(new Response(416,"",0,null), ModelTransfer.RestartRequired.class,"a");
        fails(new Response(206,"bc",2,"bytes 0-1/3"), ModelTransfer.RestartRequired.class,"a");
        fails(new Response(206,"b",1,"bytes 1-1/3"), EOFException.class,"ab");
        Response tail = new Response(206,"c",1,"bytes 2-2/3");
        ModelTransfer.fetch(() -> tail,part,model,SHA,()->false,n->{});
        if (!"bytes=2-".equals(tail.getRequestProperty("Range")) || part.exists()
                || !Files.readString(model.toPath()).equals("abc")) throw new AssertionError();
        Files.move(model.toPath(),part.toPath());
        ModelTransfer.fetch(() -> {throw new AssertionError();},part,model,SHA,()->false,n->{});
        Files.delete(model.toPath());
        fails(new Response(200,"bad",3,null), SecurityException.class,"bad");
        Files.delete(part.toPath());
        AtomicInteger checks = new AtomicInteger();
        try {
            ModelTransfer.fetch(() -> new Response(200,"abc",3,null),part,model,SHA,
                () -> checks.incrementAndGet() == 3,n->{});
            throw new AssertionError();
        } catch (ModelTransfer.Paused expected) {
            if (model.exists() || !Files.readString(part.toPath()).equals("abc")) throw new AssertionError();
        }
        Files.delete(part.toPath());
        Files.delete(dir.toPath());
        System.out.println("Transfer checks passed");
    }
}
