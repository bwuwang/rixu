package app.rixu.workspace;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class ModelCredentials {
    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "rixu-model-connection-v1";
    private static final int IV_SIZE = 12;
    private static final int TAG_BITS = 128;
    private static final int MAX_RECORD_BYTES = 4096;
    private static final byte[] CONTEXT = ALIAS.getBytes(StandardCharsets.UTF_8);

    private final Path file;
    private final Path candidate;

    ModelCredentials(Context context) {
        file = context.getNoBackupFilesDir().toPath().resolve("model-connection-v1");
        candidate = file.resolveSibling("model-connection-v1.new");
    }

    JSONObject load() throws IOException, GeneralSecurityException, JSONException {
        Files.deleteIfExists(candidate);
        byte[] stored;
        try {
            long length = Files.size(file);
            if (length <= IV_SIZE + TAG_BITS / 8 || length > MAX_RECORD_BYTES) {
                throw new GeneralSecurityException("Invalid credential record");
            }
            stored = Files.readAllBytes(file);
        } catch (NoSuchFileException absent) {
            return null;
        }
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(TAG_BITS, stored, 0, IV_SIZE));
        cipher.updateAAD(CONTEXT);
        byte[] plaintext = cipher.doFinal(stored, IV_SIZE, stored.length - IV_SIZE);
        try {
            return new JSONObject(new String(plaintext, StandardCharsets.UTF_8));
        } finally {
            Arrays.fill(plaintext, (byte) 0);
        }
    }

    void save(JSONObject credential) throws IOException, GeneralSecurityException {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key(true));
        cipher.updateAAD(CONTEXT);
        byte[] plaintext = credential.toString().getBytes(StandardCharsets.UTF_8);
        byte[] sealed;
        try {
            sealed = cipher.doFinal(plaintext);
        } finally {
            Arrays.fill(plaintext, (byte) 0);
        }
        byte[] iv = cipher.getIV();
        if (iv.length != IV_SIZE) throw new GeneralSecurityException("Invalid credential nonce");

        try {
            try (FileOutputStream stream = new FileOutputStream(candidate.toFile())) {
                stream.write(iv);
                stream.write(sealed);
                stream.getFD().sync();
            }
            Files.move(candidate, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(candidate);
        }
    }

    void clear() throws IOException {
        Files.deleteIfExists(candidate);
        Files.deleteIfExists(file);
    }

    private SecretKey key(boolean create) throws GeneralSecurityException, IOException {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE);
        keyStore.load(null);
        if (keyStore.getKey(ALIAS, null) instanceof SecretKey saved) return saved;
        if (!create) throw new GeneralSecurityException("Credential key is unavailable");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return generator.generateKey();
    }
}
