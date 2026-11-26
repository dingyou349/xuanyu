import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import spacex.astrostudycn.constants.BaZiGender;
import spacex.astrostudycn.constants.TimeZiAlg;
import spacex.astrostudycn.model.BaZi;
import spacex.astrostudycn.model.OnlyFourColumns;
import spacex.astrostudycn.controller.ChartController;

/** Uses the actual v3.13.2 constructor and life-degree code on synthetic inputs. */
public final class GuolaoFullLifeProbe {
  private static final ObjectMapper JSON = new ObjectMapper();

  private static int[] parts(BaZi b, String name) throws Exception {
    Field field = BaZi.class.getDeclaredField(name);
    field.setAccessible(true);
    return (int[]) field.get(b);
  }

  @SuppressWarnings("unchecked")
  public static void main(String[] unused) {
    try {
      run();
    } catch (Throwable error) {
      error.printStackTrace(System.err);
      System.exit(1);
    }
  }

  @SuppressWarnings("unchecked")
  private static void run() throws Exception {
    PrintStream result = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8);
    System.setOut(System.err);
    List<Map<String,Object>> cases = JSON.readValue(System.in, List.class);
    List<Map<String,Object>> output = new ArrayList<>();
    for (Map<String,Object> item : cases) {
      Map<String,Object> p = (Map<String,Object>) item.get("params");
      Map<String,Object> chart = (Map<String,Object>) item.get("chart");
      if (Boolean.TRUE.equals(item.get("controllerOnly"))) {
        Map<String,Object> before = JSON.readValue(JSON.writeValueAsString(chart), Map.class);
        Method finish = ChartController.class.getDeclaredMethod("applyZhengSiderealSu28", Map.class, Map.class);
        finish.setAccessible(true);
        finish.invoke(new ChartController(), chart, p);
        Map<String,Object> row = new LinkedHashMap<>();
        row.put("id", item.get("id"));
        row.put("controllerOnly", true);
        row.put("params", p);
        row.put("inputChart", before);
        row.put("expectedChart", chart);
        output.add(row);
        System.err.println("completed " + item.get("id"));
        continue;
      }
      int alg = ((Number) p.get("nongliTimeAlg")).intValue();
      boolean zheng = ((Number) p.get("guolaoZhengSidereal")).intValue() == 1;
      OnlyFourColumns bazi = new OnlyFourColumns(((Number) p.get("ad")).intValue(), p.get("date") + " " + p.get("time"),
          (String) p.get("zone"), (String) p.get("lon"), (String) p.get("lat"),
          true, BaZiGender.Male, TimeZiAlg.fromCode(alg), false, true);
      bazi.genLifeMasterDeg(chart, (String) p.get("guolaoLifeMode"), (String) chart.get("sunRiseTime"), zheng);
      // Invoke the actual controller step, which rewrites Zheng-sidereal
      // boundaries and each object's mansion after BaZi calculated life.
      Method finish = ChartController.class.getDeclaredMethod("applyZhengSiderealSu28", Map.class, Map.class);
      finish.setAccessible(true);
      finish.invoke(new ChartController(), chart, p);
      List<Map<String,Object>> objects = (List<Map<String,Object>>) chart.get("objects");
      Map<String,Object> life = objects.stream().filter(x -> "LifeMasterDeg74".equals(x.get("id")))
          .findFirst().orElseThrow();
      Map<String,Object> row = new LinkedHashMap<>();
      row.put("id", item.get("id"));
      row.put("params", p);
      row.put("basisParts", parts(bazi, "birthParts"));
      row.put("clockParts", parts(bazi, "oldBirthParts"));
      row.put("expected", life);
      if (((Number) p.get("doubingSu28")).intValue() == 4) {
        row.put("controllerStars", chart.get("fixedStarSu28"));
        row.put("controllerMode", chart.get("su28Mode"));
        row.put("controllerModeName", chart.get("su28ModeName"));
        row.put("controllerAyanamsha", chart.get("su28Ayanamsha"));
      }
      output.add(row);
      System.err.println("completed " + item.get("id"));
    }
    result.println(JSON.writeValueAsString(output));
    result.flush();
    // The upstream logging queue starts a non-daemon worker in this standalone
    // probe. Terminate our own JVM after the output has been flushed.
    System.exit(0);
  }
}
