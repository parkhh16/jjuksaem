package com.jjuksaem.catalog;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "move")
public class MoveEntity {
    @Id
    private String id;
    private String name;
    private String testGuide;
    private String stretchGuide;
    private String animationKey;
    private short sortOrder;

    protected MoveEntity() {}

    public String getId() { return id; }
    public int getSortOrder() { return sortOrder; }
    public String getName() { return name; }
    public String getTestGuide() { return testGuide; }
    public String getStretchGuide() { return stretchGuide; }
    public String getAnimationKey() { return animationKey; }
}
