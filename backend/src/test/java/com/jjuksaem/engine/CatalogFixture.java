package com.jjuksaem.engine;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 테스트용 카탈로그. tools/gen-catalog.mjs가 만든 catalog.json(시드 SQL과 같은 원본)을 읽는다. */
public final class CatalogFixture {

    private static Catalog cached;

    public static synchronized Catalog load() {
        if (cached != null) {
            return cached;
        }
        try (InputStream in = CatalogFixture.class.getResourceAsStream("/catalog.json")) {
            JsonNode root = JsonMapper.builder().build().readTree(in);
            Map<String, Catalog.ZoneDef> zones = new LinkedHashMap<>();
            root.get("zones").properties().forEach(e -> zones.put(e.getKey(),
                    new Catalog.ZoneDef(e.getKey(), e.getValue().get("name").asString(), e.getValue().get("sided").asBoolean())));
            Map<String, Catalog.MuscleDef> muscles = new LinkedHashMap<>();
            root.get("muscles").properties().forEach(e -> {
                JsonNode m = e.getValue();
                List<Catalog.ZoneWeight> zw = new ArrayList<>();
                m.get("zones").forEach(z -> zw.add(new Catalog.ZoneWeight(z.get("zoneId").asString(), z.get("weight").asDouble())));
                LinkedHashSet<String> tests = new LinkedHashSet<>();
                m.get("tests").forEach(t -> tests.add(t.asString()));
                List<String> stretches = new ArrayList<>();
                m.get("stretches").forEach(s -> stretches.add(s.asString()));
                muscles.put(e.getKey(), new Catalog.MuscleDef(e.getKey(), m.get("name").asString(), zw, tests, stretches));
            });
            Map<String, Catalog.MoveDef> moves = new LinkedHashMap<>();
            root.get("moves").properties().forEach(e -> {
                JsonNode m = e.getValue();
                moves.put(e.getKey(), new Catalog.MoveDef(e.getKey(), m.get("name").asString(),
                        m.get("testGuide").isNull() ? null : m.get("testGuide").asString(),
                        m.get("stretchGuide").asString(), m.get("animationKey").asString()));
            });
            cached = new Catalog(zones, muscles, moves);
            return cached;
        } catch (Exception e) {
            throw new IllegalStateException("catalog.json을 읽지 못함", e);
        }
    }

    private CatalogFixture() {}
}
