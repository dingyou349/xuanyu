import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import spacex.astrostudycn.service.QizhengMoiraRuleService;

/** Reference Java service, run solely on generated synthetic charts. */
public final class GuolaoMastersProbe {
  @SuppressWarnings("unchecked")
  public static void main(String[] args) throws Exception {
    ObjectMapper json = new ObjectMapper();
    List<Map<String, Object>> rows = json.readValue(System.in, List.class);
    PrintStream out = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8);
    System.setOut(System.err);
    QizhengMoiraRuleService service = new QizhengMoiraRuleService();
    for (Map<String, Object> row : rows) {
      Map<String, Object> rules = service.analyze((Map<String, Object>) row.get("result"), (Map<String, Object>) row.get("params"));
      row.put("anchors", rules.get("anchors"));
      row.put("lifeModeName", rules.get("lifeModeName"));
    }
    out.println(json.writeValueAsString(rows));
    out.flush();
    System.exit(0);
  }
}
