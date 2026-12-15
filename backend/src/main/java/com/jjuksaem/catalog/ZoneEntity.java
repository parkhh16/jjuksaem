package com.jjuksaem.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "zone")
public class ZoneEntity {
    @Id
    private String id;
    private String name;
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(length = 1)
    private String view;
    private boolean sided;
    private short sortOrder;

    protected ZoneEntity() {}

    public String getId() { return id; }
    public int getSortOrder() { return sortOrder; }
    public String getName() { return name; }
    public String getView() { return view; }
    public boolean isSided() { return sided; }
}
