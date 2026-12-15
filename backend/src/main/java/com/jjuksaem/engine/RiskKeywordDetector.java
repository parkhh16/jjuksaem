package com.jjuksaem.engine;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 스트레칭을 권하면 안 되는 위험 신호를 문장에서 찾는다.
 * v0.3부터 LLM 판별과 함께 쓰며, 둘 중 하나라도 걸리면 중단한다.
 */
public final class RiskKeywordDetector {

    private static final Pattern RISK = Pattern.compile(
            "저려|저림|저리|마비|감각이|힘이 안|넘어졌|다쳤|사고|부었|붓고|열이|가슴이 답답|숨이");

    public Optional<String> detect(String text) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        var m = RISK.matcher(text);
        return m.find() ? Optional.of(m.group()) : Optional.empty();
    }
}
