package com.horosa.mobile;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Component;

/** Adapt only validated catalog options to the pinned Java and Python domain contracts. */
@Component
class ModuleArguments {
  final ObjectMapper json;
  ModuleArguments(ObjectMapper json) { this.json = json; }

  ObjectNode map(ModuleInput.Validated input) {
    JsonNode p = input.params();
    ObjectNode o = input.options();
    ObjectNode args = common(p, "");
    String kind = input.module().kind();
    if (input.module().python()) {
      LocalDate date = LocalDate.parse(p.path("date").asText());
      LocalTime time = LocalTime.parse(p.path("time").asText());
      args.put("year", date.getYear()).put("month", date.getMonthValue()).put("day", date.getDayOfMonth());
      args.put("hour", time.getHour()).put("minute", time.getMinute()).put("second", time.getSecond());
    }
    switch (kind) {
      case "relocation" -> {
        args.put("relocLat", direction(o.path("relocationLatitude").asDouble(), true));
        args.put("relocLon", direction(o.path("relocationLongitude").asDouble(), false));
      }
      case "synastry", "composite" -> {
        ObjectNode inner = args;
        args = json.createObjectNode();
        args.set("inner", inner);
        args.set("outer", common(o, "second"));
        args.put("relative", kind.equals("synastry") ? 2 : 1);
        args.put("hsys", p.path("hsys").asInt(0)).put("zodiacal", p.path("zodiacal").asInt(0));
        ((ObjectNode) args.path("outer")).put("hsys", p.path("hsys").asInt(0)).put("zodiacal", p.path("zodiacal").asInt(0));
      }
      case "profection", "solararc", "solarreturn", "lunarreturn", "planetaryarc" -> {
        args.put("datetime", o.path("targetDate").asText() + " " + o.path("targetTime").asText());
        args.put("dirZone", o.path("targetZone").asText(p.path("zone").asText()));
        args.put("dirLat", direction(o.path("targetLatitude").asDouble(p.path("latitude").asDouble()), true));
        args.put("dirLon", direction(o.path("targetLongitude").asDouble(p.path("longitude").asDouble()), false));
        if (kind.equals("planetaryarc")) args.set("arcSource", o.path("arcSource"));
      }
      default -> args.setAll(o);
    }
    if (kind.equals("taiyi")) args.put("sex", p.path("gender").asText().equals("male") ? "男" : "女");
    if (kind.equals("geomancy")) args.put("castMethod", "manual").put("questionType", "custom");
    return args;
  }

  private ObjectNode common(JsonNode p, String prefix) {
    ObjectNode args = json.createObjectNode();
    for (String field : List.of("date", "time", "zone")) args.put(field, p.path(key(prefix, field)).asText());
    args.put("lat", direction(p.path(key(prefix, "latitude")).asDouble(), true));
    args.put("lon", direction(p.path(key(prefix, "longitude")).asDouble(), false));
    args.put("gender", p.path(key(prefix, "gender")).asText().equals("male"));
    args.put("hsys", p.path("hsys").asInt(0)).put("zodiacal", p.path("zodiacal").asInt(0)).put("ad", 1);
    return args;
  }
  private static String key(String prefix, String field) {
    return prefix.isEmpty() ? field : prefix + Character.toUpperCase(field.charAt(0)) + field.substring(1);
  }
  static String direction(double value, boolean lat) {
    long minutes = Math.round(Math.abs(value) * 60);
    return minutes / 60 + (lat ? (value < 0 ? "s" : "n") : (value < 0 ? "w" : "e"))
        + String.format(Locale.ROOT, "%02d", minutes % 60);
  }
}
