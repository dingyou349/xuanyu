package boundless.spring.help.interceptor;

import java.util.LinkedHashMap;
import java.util.Map;

/** Test-only transport for the unchanged reference controller source. */
public final class TransData {
  private static Map<String, Object> request = new LinkedHashMap<>();
  private static Map<String, Object> response = new LinkedHashMap<>();

  public static void reset(Map<String, Object> incoming) {
    request = incoming;
    response = new LinkedHashMap<>();
  }

  public static Object get(String key) { return request.get(key); }
  public static void set(Map<String, Object> value) { response = value; }
  public static Map<String, Object> result() { return response; }
}
