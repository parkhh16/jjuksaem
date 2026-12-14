package com.jjuksaem.assessment;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TestResultRepository extends JpaRepository<TestResult, Long> {
    List<TestResult> findByAssessmentIdOrderBySeq(Long assessmentId);
}
