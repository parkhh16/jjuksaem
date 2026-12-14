package com.jjuksaem.catalog;

import com.jjuksaem.engine.Catalog;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** 프론트가 처음 한 번 받아 두는 카탈로그. 부위 좌표는 프론트 모델 데이터에 있다. */
public record CatalogResponse(List<Zone> zones, List<Muscle> muscles, List<Move> moves) {

    public record Zone(String id, String name, String view, boolean sided) {}

    public record Muscle(String id, String name, List<ZoneWeight> zones, List<String> testMoves, List<String> stretchMoves) {}

    public record ZoneWeight(String zoneId, double weight) {}

    public record Move(String id, String name, String testGuide, String stretchGuide, String animationKey) {}

    static CatalogResponse from(Catalog catalog, List<ZoneEntity> zoneEntities) {
        Map<String, String> views = zoneEntities.stream().collect(Collectors.toMap(ZoneEntity::getId, ZoneEntity::getView));
        return new CatalogResponse(
                catalog.zones().values().stream().map(z -> new Zone(z.id(), z.name(), views.get(z.id()), z.sided())).toList(),
                catalog.muscles().values().stream().map(m -> new Muscle(m.id(), m.name(),
                        m.zones().stream().map(zw -> new ZoneWeight(zw.zoneId(), zw.weight())).toList(),
                        List.copyOf(m.testMoves()), m.stretchMoves())).toList(),
                catalog.moves().values().stream().map(m -> new Move(m.id(), m.name(), m.testGuide(), m.stretchGuide(), m.animationKey())).toList());
    }
}
