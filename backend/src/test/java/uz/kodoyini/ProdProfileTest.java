package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import uz.kodoyini.judge.Judge;

/** prod bilan birga test yoki dev adashib yoqilsa ham, prod qoidalari ustun. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "dev", "nodb", "prod"})
class ProdProfileTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private Judge judge;

    @Test
    void fakeJudgeIsNotUsed() {
        assertThat(judge.getClass().getSimpleName()).isEqualTo("RedisJudge");
    }

    @Test
    void openApiIsOff() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isNotFound());
        mvc.perform(get("/swagger-ui/index.html")).andExpect(status().isNotFound());
        mvc.perform(get("/swagger-ui.html")).andExpect(status().isNotFound());
    }
}
