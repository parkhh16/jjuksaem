package com.jjuksaem.catalog;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "muscle")
public class MuscleEntity {
    @Id
    private String id;
    private String name;
    private short sortOrder;

    protected MuscleEntity() {}

    public String getId() { return id; }
    public int getSortOrder() { return sortOrder; }
    public String getName() { return name; }
}
