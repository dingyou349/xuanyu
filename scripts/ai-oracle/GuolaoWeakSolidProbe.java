import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Calls the original v3.13.2 Moira rule engine's actual weak/solid calculation. */
public final class GuolaoWeakSolidProbe {
  @SuppressWarnings("unchecked")
  public static void main(String[] args) throws Exception {
    ObjectMapper json = new ObjectMapper();
    List<Map<String, Object>> cases = json.readValue(System.in, List.class);
    Class<?> type = Class.forName("spacex.astrostudycn.service.MoiraPropRuleEngine");
    Constructor<?> constructor = type.getDeclaredConstructor();
    constructor.setAccessible(true);
    Object engine = constructor.newInstance();
    Method calculate = type.getDeclaredMethod("buildWeakSolid", String[].class, int.class);
    calculate.setAccessible(true);
    List<Map<String, Object>> result = new ArrayList<>();
    for (Map<String, Object> entry : cases) {
      List<String> poles = (List<String>) entry.get("pillars");
      Map<String, Object> row = new LinkedHashMap<>(entry);
      row.put("weakSolid", calculate.invoke(engine, (Object) poles.toArray(new String[0]),
          ((Number) entry.get("lifeSign")).intValue()));
      result.add(row);
    }
    PrintStream out = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8);
    out.println(json.writeValueAsString(result));
    out.flush();
  }
}
