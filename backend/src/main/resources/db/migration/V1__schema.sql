-- v0.2 스키마. 설계 근거는 docs/ERD.md
-- sort_order: 동점일 때 결과가 항상 같도록 엔진이 이 순서로 비교한다.

CREATE TABLE zone (
    id      VARCHAR(40)  PRIMARY KEY,
    name    VARCHAR(40)  NOT NULL,
    view    CHAR(1)      NOT NULL CHECK (view IN ('F', 'B')),
    sided   BOOLEAN      NOT NULL,
    sort_order SMALLINT  NOT NULL
);

CREATE TABLE muscle (
    id      VARCHAR(40)  PRIMARY KEY,
    name    VARCHAR(60)  NOT NULL,
    sort_order SMALLINT  NOT NULL
);

CREATE TABLE muscle_zone (
    muscle_id  VARCHAR(40)   NOT NULL REFERENCES muscle (id),
    zone_id    VARCHAR(40)   NOT NULL REFERENCES zone (id),
    weight     NUMERIC(3, 2) NOT NULL CHECK (weight > 0 AND weight <= 1),
    sort_order SMALLINT      NOT NULL,
    PRIMARY KEY (muscle_id, zone_id)
);

CREATE TABLE move (
    id             VARCHAR(40)  PRIMARY KEY,
    name           VARCHAR(60)  NOT NULL,
    test_guide     TEXT,
    stretch_guide  TEXT         NOT NULL,
    animation_key  VARCHAR(40)  NOT NULL,
    sort_order     SMALLINT     NOT NULL
);

CREATE TABLE muscle_move (
    muscle_id   VARCHAR(40)  NOT NULL REFERENCES muscle (id),
    move_id     VARCHAR(40)  NOT NULL REFERENCES move (id),
    role        VARCHAR(10)  NOT NULL CHECK (role IN ('TEST', 'STRETCH')),
    sort_order  SMALLINT     NOT NULL,
    PRIMARY KEY (muscle_id, move_id, role)
);

CREATE TABLE assessment (
    id                BIGSERIAL    PRIMARY KEY,
    side              CHAR(1)      NOT NULL CHECK (side IN ('L', 'R', 'B')),
    pain_before       SMALLINT     NOT NULL CHECK (pain_before BETWEEN 0 AND 10),
    zone_ratios       JSONB        NOT NULL,
    status            VARCHAR(20)  NOT NULL CHECK (status IN ('IN_PROGRESS', 'CONCLUDED', 'FLAGGED')),
    flag_reason       VARCHAR(200),
    engine_version    VARCHAR(20)  NOT NULL,
    result_muscle_id  VARCHAR(40)  REFERENCES muscle (id),
    result            JSONB,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    concluded_at      TIMESTAMPTZ
);

CREATE TABLE test_result (
    id             BIGSERIAL    PRIMARY KEY,
    assessment_id  BIGINT       NOT NULL REFERENCES assessment (id),
    seq            SMALLINT     NOT NULL CHECK (seq BETWEEN 1 AND 2),
    move_id        VARCHAR(40)  NOT NULL REFERENCES move (id),
    response       VARCHAR(10)  NOT NULL CHECK (response IN ('FELT', 'NONE', 'HURT')),
    zone_ratios    JSONB        NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (assessment_id, seq)
);

CREATE INDEX idx_test_result_assessment ON test_result (assessment_id);
