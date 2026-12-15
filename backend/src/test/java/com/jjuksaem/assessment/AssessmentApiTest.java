package com.jjuksaem.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.jjuksaem.catalog.CatalogService;
import com.jjuksaem.engine.CatalogFixture;
import com.jjuksaem.support.PostgresTestBase;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.DisplayNameGeneration;
import org.junit.jupiter.api.DisplayNameGenerator;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@DisplayNameGeneration(DisplayNameGenerator.ReplaceUnderscores.class)
class AssessmentApiTest extends PostgresTestBase {

    @Autowired MockMvc mvc;
    @Autowired CatalogService catalogService;

    private static final String ARMPIT = """
            {"zoneRatios": {"b_armpitBack": 0.6, "f_armpit": 0.4}, "side": "R", "painBefore": 4,
             "inputText": "오른쪽 겨드랑이 뒤가 땡겨"}""";

    private String createArmpit() throws Exception {
        return mvc.perform(post("/api/v1/assessments").contentType(MediaType.APPLICATION_JSON).content(ARMPIT))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    void DB에_적재한_카탈로그가_프로토타입_데이터와_같다() {
        assertThat(catalogService.catalog()).isEqualTo(CatalogFixture.load());
    }

    @Test
    void 카탈로그를_조회한다() throws Exception {
        mvc.perform(get("/api/v1/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.zones", hasSize(37)))
                .andExpect(jsonPath("$.muscles", hasSize(30)))
                .andExpect(jsonPath("$.moves", hasSize(28)));
    }

    @Test
    void 평가_시작부터_결론까지_진행한다() throws Exception {
        String created = createArmpit();
        Integer id = JsonPath.read(created, "$.id");
        assertThat((String) JsonPath.read(created, "$.status")).isEqualTo("IN_PROGRESS");
        assertThat((String) JsonPath.read(created, "$.candidates[0].muscleId")).isEqualTo("lat");
        String move = JsonPath.read(created, "$.nextTest.moveId");

        mvc.perform(post("/api/v1/assessments/{id}/test-results", id).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"moveId\": \"" + move + "\", \"response\": \"FELT\", \"zoneRatios\": {\"b_armpitBack\": 1.0}}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tests", hasSize(1)))
                .andExpect(jsonPath("$.tests[0].moveId").value(move));

        String conclusion = mvc.perform(post("/api/v1/assessments/{id}/conclusion", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topMuscle.id").value("lat"))
                .andExpect(jsonPath("$.evidence.tests", hasSize(1)))
                .andExpect(jsonPath("$.intensity.level").value(3))
                .andExpect(jsonPath("$.routine[0].targetMuscleName", notNullValue()))
                .andExpect(jsonPath("$.routine[0].holdSeconds").value(30))
                .andReturn().getResponse().getContentAsString();

        String again = mvc.perform(post("/api/v1/assessments/{id}/conclusion", id))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(again).isEqualTo(conclusion);

        mvc.perform(get("/api/v1/assessments/{id}", id))
                .andExpect(jsonPath("$.status").value("CONCLUDED"))
                .andExpect(jsonPath("$.nextTest", nullValue()));
    }

    @Test
    void 위험_신호가_있으면_중단하고_결론을_주지_않는다() throws Exception {
        String created = mvc.perform(post("/api/v1/assessments").contentType(MediaType.APPLICATION_JSON).content("""
                        {"zoneRatios": {"b_neckSide": 1.0}, "side": "L", "painBefore": 6, "inputText": "목이 아프고 손끝까지 저려요"}"""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("FLAGGED"))
                .andExpect(jsonPath("$.candidates", hasSize(0)))
                .andExpect(jsonPath("$.nextTest", nullValue()))
                .andReturn().getResponse().getContentAsString();
        Integer id = JsonPath.read(created, "$.id");

        mvc.perform(post("/api/v1/assessments/{id}/conclusion", id))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ASSESSMENT_FLAGGED"));
    }

    @Test
    void 안내하지_않은_확인_동작은_받지_않는다() throws Exception {
        Integer id = JsonPath.read(createArmpit(), "$.id");

        mvc.perform(post("/api/v1/assessments/{id}/test-results", id).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"moveId\": \"wallCalf\", \"response\": \"NONE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("UNEXPECTED_TEST_MOVE"));
    }

    @Test
    void 같은_확인_동작_결과를_동시에_보내면_하나만_저장된다() throws Exception {
        String created = createArmpit();
        Integer id = JsonPath.read(created, "$.id");
        String move = JsonPath.read(created, "$.nextTest.moveId");
        String body = "{\"moveId\": \"" + move + "\", \"response\": \"NONE\"}";

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            results.add(pool.submit(() -> {
                start.await();
                return mvc.perform(post("/api/v1/assessments/{id}/test-results", id)
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
            }));
        }
        start.countDown();
        List<Integer> statuses = new ArrayList<>();
        for (var f : results) {
            statuses.add(f.get());
        }
        pool.shutdown();

        assertThat(statuses).contains(200);
        mvc.perform(get("/api/v1/assessments/{id}", id)).andExpect(jsonPath("$.tests", hasSize(1)));
    }

    @Test
    void 없는_평가는_404를_돌려준다() throws Exception {
        mvc.perform(get("/api/v1/assessments/{id}", 999999))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ASSESSMENT_NOT_FOUND"))
                .andExpect(jsonPath("$.traceId", notNullValue()));
    }

    @Test
    void 통증_점수가_범위를_벗어나면_400을_돌려준다() throws Exception {
        mvc.perform(post("/api/v1/assessments").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"zoneRatios\": {\"f_knee\": 1.0}, \"side\": \"R\", \"painBefore\": 11}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void 카탈로그에_없는_부위만_보내면_400을_돌려준다() throws Exception {
        mvc.perform(post("/api/v1/assessments").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"zoneRatios\": {\"nowhere\": 1.0}, \"side\": \"R\", \"painBefore\": 3}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("NO_VALID_ZONE"));
    }

    @Test
    void API_문서가_열린다() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andExpect(jsonPath("$.paths['/api/v1/assessments']", notNullValue()));
    }
}
