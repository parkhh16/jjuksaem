package com.jjuksaem.engine;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 엔진이 쓰는 카탈로그. DB와 무관한 순수 자료구조다.
 * 맵은 입력 순서를 유지해야 한다 (동점일 때 결과가 항상 같도록).
 */
public record Catalog(Map<String, ZoneDef> zones, Map<String, MuscleDef> muscles, Map<String, MoveDef> moves) {

    public Catalog {
        zones = new LinkedHashMap<>(zones);
        muscles = new LinkedHashMap<>(muscles);
        moves = new LinkedHashMap<>(moves);
    }

    public record ZoneDef(String id, String name, boolean sided) {}

    /** zones: 첫 항목이 근육 위치(가중치 1.0), 나머지는 통증이 퍼지는 곳(0.6). */
    public record MuscleDef(String id, String name, List<ZoneWeight> zones, Set<String> testMoves, List<String> stretchMoves) {
        public double overlap(Map<String, Double> zoneRatios) {
            double sum = 0;
            for (ZoneWeight zw : zones) {
                sum += zoneRatios.getOrDefault(zw.zoneId(), 0.0) * zw.weight();
            }
            return sum;
        }
    }

    public record ZoneWeight(String zoneId, double weight) {}

    public record MoveDef(String id, String name, String testGuide, String stretchGuide, String animationKey) {}
}
