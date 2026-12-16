import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.DataOutputStream;
import java.nio.charset.StandardCharsets;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.hwpf.HWPFDocument;
import org.apache.poi.hwpf.extractor.WordExtractor;
import org.apache.tika.metadata.Metadata;
import org.apache.tika.parser.AutoDetectParser;

/** Private stdin/stdout protocol for the local Rust document endpoint. */
public final class MaterialExtractor {
    private static final int FILE_LIMIT = 30 * 1024 * 1024;
    private static final int TEXT_LIMIT = 2_000_000;
    private static final int PDF_PAGE_LIMIT = 500;

    public static void main(String[] args) throws Exception {
        if (args.length != 2 || !(args[0].equals("pdf") || args[0].equals("doc"))) {
            System.exit(2);
        }
        byte[] input = System.in.readNBytes(FILE_LIMIT + 1);
        if (input.length > FILE_LIMIT) {
            System.exit(2);
        }

        DataOutputStream output = new DataOutputStream(System.out);
        String mime = "";
        if (Boolean.parseBoolean(args[1])) {
            try (BufferedInputStream stream = new BufferedInputStream(new ByteArrayInputStream(input))) {
                mime = new AutoDetectParser().getDetector().detect(stream, new Metadata()).toString();
            } catch (Exception ignored) {
                // The reference leaves the MIME type empty if probing fails.
            }
        }
        String text;
        int count;
        try {
            if (args[0].equals("pdf")) {
                try (PDDocument document = PDDocument.load(input)) {
                    count = document.getNumberOfPages();
                    PDFTextStripper stripper = new PDFTextStripper();
                    stripper.setEndPage(PDF_PAGE_LIMIT);
                    text = stripper.getText(document);
                }
            } else {
                try (HWPFDocument document = new HWPFDocument(new ByteArrayInputStream(input));
                     WordExtractor extractor = new WordExtractor(document)) {
                    text = extractor.getText();
                    count = document.getRange() == null ? 0 : document.getRange().numParagraphs();
                }
            }
        } catch (Exception error) {
            output.writeByte(1);
            String message = String.valueOf(error.getMessage());
            output.write(message.substring(0, Math.min(message.length(), TEXT_LIMIT))
                    .getBytes(StandardCharsets.UTF_8));
            output.flush();
            return;
        }

        text = text == null ? "" : text.trim();
        boolean truncated = text.length() > TEXT_LIMIT;
        output.writeByte(0);
        output.writeInt(count);
        output.writeBoolean(truncated);
        output.write(mime.getBytes(StandardCharsets.UTF_8));
        output.writeByte('\n');
        output.write(text.substring(0, Math.min(TEXT_LIMIT, text.length())).getBytes(StandardCharsets.UTF_8));
        output.flush();
    }
}
