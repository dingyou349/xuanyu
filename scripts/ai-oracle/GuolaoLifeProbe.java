import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.util.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import sun.misc.Unsafe;
import spacex.astrostudycn.model.BaZi;

/** Synthetic fixtures from the v3.13.2 BaZi class; no real birth data. */
public final class GuolaoLifeProbe {
  private static final String[] ZHI = {"子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"};
  private static final ObjectMapper JSON = new ObjectMapper();
  private static BaZi create(String basis, String raw) throws Exception {
    Field uf = Unsafe.class.getDeclaredField("theUnsafe"); uf.setAccessible(true);
    BaZi b = (BaZi)((Unsafe) uf.get(null)).allocateInstance(BaZi.class);
    setParts(b, "birthParts", basis); setParts(b, "oldBirthParts", raw);
    return b;
  }
  private static void setParts(BaZi b, String field, String time) throws Exception {
    String[] p = time.split(":");
    Field f = BaZi.class.getDeclaredField(field); f.setAccessible(true);
    f.set(b, new int[] {2000,1,1,Integer.parseInt(p[0]),Integer.parseInt(p[1]),Integer.parseInt(p[2])});
  }
  private static Map<String,Object> caseOf(String id, String mode, String coord, double lon, double ra,
      String basis, String raw, String rise, boolean rawBasis) throws Exception {
    Map<String,Object> sun = new LinkedHashMap<>();
    sun.put("id","Sun"); sun.put("lon",lon); sun.put("ra",ra); sun.put("decl",10.0); sun.put("house","House2");
    List<Map<String,Object>> bodies = new ArrayList<>(); bodies.add(sun);
    List<Map<String,Object>> houses = new ArrayList<>();
    for (int i=0;i<12;i++) houses.add(new LinkedHashMap<>(Map.of("id","House"+(i+1),"lon",i*30.0,"size",30.0)));
    List<Map<String,Object>> stars = new ArrayList<>();
    for (int i=0;i<12;i++) stars.add(new LinkedHashMap<>(Map.of("name","S"+i,"ra",i*30.0)));
    Map<String,Object> chart = new LinkedHashMap<>(); chart.put("displayCoord",coord); chart.put("objects",bodies); chart.put("houses",houses); chart.put("fixedStarSu28",stars); chart.put("sunRiseTime",rise);
    Map<String,Object> input = JSON.readValue(JSON.writeValueAsString(chart), LinkedHashMap.class);
    create(basis,raw).genLifeMasterDeg(chart,mode,rise,rawBasis);
    Map<String,Object> actual = bodies.stream().filter(x -> "LifeMasterDeg74".equals(x.get("id"))).findFirst().orElseThrow();
    Map<String,Object> c = new LinkedHashMap<>();
    c.put("id",id); c.put("chart",input);
    c.put("core",Map.of("calendar",Map.of("basisTime","2000-01-01 "+basis,"clockTime","2000-01-01 "+raw)));
    c.put("args",Map.of("guolaoLifeMode",mode,"guolaoZhengSidereal",rawBasis ? 1 : 0));
    c.put("expected",actual);
    return c;
  }
  public static void main(String[] unused) throws Exception {
    System.setOut(new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8));
    List<Map<String,Object>> cases = new ArrayList<>();
    for (String coord : new String[]{"equatorial","ecliptic"}) {
      for (String zhi : ZHI) cases.add(caseOf("custom-"+coord+"-"+zhi,zhi,coord,42.3,39.7,"11:23:45","09:14:30","05:47:22",false));
      for (String mode : new String[]{"yumao","gumao"}) {
        cases.add(caseOf(mode+"-"+coord+"-day",mode,coord,42.3,39.7,"11:23:45","09:14:30","05:47:22",false));
        cases.add(caseOf(mode+"-"+coord+"-raw",mode,coord,42.3,39.7,"11:23:45","09:14:30","05:47:22",true));
        cases.add(caseOf(mode+"-"+coord+"-wrap",mode,coord,359.8,0.1,"00:00:00","23:59:59","06:00:00",false));
        cases.add(caseOf(mode+"-"+coord+"-boundary",mode,coord,30.0,29.999,"05:59:59","06:00:00","06:00:00",false));
      }
    }
    Map<String,Object> out = new LinkedHashMap<>();
    out.put("source","BaZi.java v3.13.2 af88b0de95796e3b3024ca9f7709bd5312a96f7e; Swiss cotrans at 23.44 degrees");
    out.put("cases",cases);
    System.out.println(JSON.writeValueAsString(out));
  }
}
