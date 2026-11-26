import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import boundless.spring.help.interceptor.TransData;
import spacex.astrostudycn.controller.QizhengMoiraController;
import spacex.astrostudycn.service.QizhengMoiraRuleService;

/** Execute the original Java service on synthetic charts; no production port is involved. */
public final class BackendMoiraOracleProbe {
  @SuppressWarnings("unchecked")
  public static void main(String[] args) throws Exception {
    ObjectMapper json = new ObjectMapper();
    List<Map<String, Object>> cases = json.readValue(System.in, List.class);
    PrintStream output = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8);
    System.setOut(System.err);
    QizhengMoiraRuleService service = new QizhengMoiraRuleService();
    QizhengMoiraController controller = new QizhengMoiraController();
    for (Map<String, Object> row : cases) {
      Map<String, Object> request = (Map<String, Object>) row.get("request");
      if ("controller".equals(row.get("scope"))) {
        TransData.reset(request);
        controller.moira();
        row.put("expected", TransData.result());
      } else {
        Map<String, Object> params = (Map<String, Object>) request.getOrDefault("params", Collections.emptyMap());
        Map<String, Object> transit = (Map<String, Object>) request.getOrDefault("transitChartObj", Collections.emptyMap());
        Map<String, Object> transitParams = (Map<String, Object>) request.getOrDefault("transitParams", Collections.emptyMap());
        row.put("expected", service.analyze((Map<String, Object>) request.get("chartObj"), params, transit, transitParams));
      }
    }
    output.println(json.writeValueAsString(cases));
    output.flush();
  }
}
