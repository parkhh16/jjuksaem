package com.jjuksaem.engine;

import java.util.Map;

/** 확인 동작 1회의 결과. zoneRatios는 같이 당긴 부위 비율이며 NONE·HURT면 비어 있다. */
public record TestObservation(String moveId, TestResponse response, Map<String, Double> zoneRatios) {
    public TestObservation {
        zoneRatios = zoneRatios == null ? Map.of() : Map.copyOf(zoneRatios);
    }
}
