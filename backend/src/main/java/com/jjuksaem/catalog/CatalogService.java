package com.jjuksaem.catalog;

import com.jjuksaem.engine.Catalog;
import com.jjuksaem.engine.InferenceEngine;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * DB 카탈로그를 엔진용 자료구조로 바꿔 메모리에 둔다.
 * 카탈로그는 마이그레이션으로만 바뀌므로 처음 한 번만 읽는다.
 */
@Service
public class CatalogService {

    private final ZoneRepository zones;
    private final MuscleRepository muscles;
    private final MoveRepository moves;
    private final CatalogQueryRepository links;

    private volatile Loaded loaded;

    public CatalogService(ZoneRepository zones, MuscleRepository muscles, MoveRepository moves, CatalogQueryRepository links) {
        this.zones = zones;
        this.muscles = muscles;
        this.moves = moves;
        this.links = links;
    }

    private record Loaded(Catalog catalog, InferenceEngine engine, CatalogResponse response) {}

    public Catalog catalog() {
        return load().catalog();
    }

    public InferenceEngine engine() {
        return load().engine();
    }

    public CatalogResponse response() {
        return load().response();
    }

    private Loaded load() {
        Loaded l = loaded;
        if (l == null) {
            synchronized (this) {
                if (loaded == null) {
                    loaded = build();
                }
                l = loaded;
            }
        }
        return l;
    }

    private Loaded build() {
        Map<String, Catalog.ZoneDef> zoneDefs = new LinkedHashMap<>();
        zones.findAll().stream().sorted(Comparator.comparingInt(ZoneEntity::getSortOrder))
                .forEach(z -> zoneDefs.put(z.getId(), new Catalog.ZoneDef(z.getId(), z.getName(), z.isSided())));

        Map<String, List<Catalog.ZoneWeight>> zoneWeights = new LinkedHashMap<>();
        links.muscleZones().forEach(r -> zoneWeights.computeIfAbsent(r.muscleId(), k -> new ArrayList<>())
                .add(new Catalog.ZoneWeight(r.zoneId(), r.weight())));
        Map<String, LinkedHashSet<String>> tests = new LinkedHashMap<>();
        Map<String, List<String>> stretches = new LinkedHashMap<>();
        links.muscleMoves().forEach(r -> {
            if ("TEST".equals(r.role())) {
                tests.computeIfAbsent(r.muscleId(), k -> new LinkedHashSet<>()).add(r.moveId());
            } else {
                stretches.computeIfAbsent(r.muscleId(), k -> new ArrayList<>()).add(r.moveId());
            }
        });

        Map<String, Catalog.MuscleDef> muscleDefs = new LinkedHashMap<>();
        muscles.findAll().stream().sorted(Comparator.comparingInt(MuscleEntity::getSortOrder))
                .forEach(m -> muscleDefs.put(m.getId(), new Catalog.MuscleDef(m.getId(), m.getName(),
                        zoneWeights.getOrDefault(m.getId(), List.of()),
                        tests.getOrDefault(m.getId(), new LinkedHashSet<>()),
                        stretches.getOrDefault(m.getId(), List.of()))));

        Map<String, Catalog.MoveDef> moveDefs = new LinkedHashMap<>();
        moves.findAll().stream().sorted(Comparator.comparingInt(MoveEntity::getSortOrder))
                .forEach(m -> moveDefs.put(m.getId(), new Catalog.MoveDef(m.getId(), m.getName(),
                        m.getTestGuide(), m.getStretchGuide(), m.getAnimationKey())));

        Catalog catalog = new Catalog(zoneDefs, muscleDefs, moveDefs);
        return new Loaded(catalog, new InferenceEngine(catalog), CatalogResponse.from(catalog, zones.findAll()));
    }
}
