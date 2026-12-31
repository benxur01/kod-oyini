package uz.kodoyini.quiz;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.List;
import uz.kodoyini.quiz.QuizDtos.TaskInput;

/** Savol turiga qarab talab qilinadigan maydonlar: bazada faqat o'ynasa bo'ladigan savol turadi. */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = CompleteTask.Validator.class)
@interface CompleteTask {

    String message() default "";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<CompleteTask, TaskInput> {

        private static final int MAX_QUESTION = 300;
        private static final String REQUIRED = "{jakarta.validation.constraints.NotBlank.message}";

        @Override
        public boolean isValid(TaskInput task, ConstraintValidatorContext context) {
            context.disableDefaultConstraintViolation();
            Problems found = new Problems(context);
            TaskType type = task.type();
            Integer seconds = task.timeLimitSeconds();
            if (seconds != null && seconds < type.minSeconds()) {
                found.add("timeLimitSeconds", "Kamida %d bo'lishi kerak.".formatted(type.minSeconds()));
            } else if (seconds != null && seconds > type.maxSeconds()) {
                found.add("timeLimitSeconds", "Ko'pi bilan %d bo'lishi kerak.".formatted(type.maxSeconds()));
            }
            found.required("statement", task.statement());
            if (type == TaskType.CODE) {
                found.required("title", task.title());
                found.required("sampleCheck", task.sampleCheck());
                found.required("sampleOutput", task.sampleOutput());
            } else {
                if (task.statement() != null && task.statement().strip().length() > MAX_QUESTION) {
                    found.add("statement", "Savol ko'pi bilan 300 belgi bo'lishi mumkin.");
                }
                checkAnswers(type, task.answers(), found);
            }
            return found.none;
        }

        private static void checkAnswers(TaskType type, List<Answer> answers, Problems found) {
            int count = answers == null ? 0 : answers.size();
            if (count < 2 || type == TaskType.TRUE_FALSE && count > 2) {
                found.add("answers", type == TaskType.QUIZ ? "Kamida ikkita javob yozing." : "Ikkita javob bo'lishi kerak.");
                return;
            }
            long correct = answers.stream().filter(a -> a != null && a.correct()).count();
            if (correct == 0) {
                found.add("answers", "To'g'ri javobni belgilang.");
            } else if (type == TaskType.TRUE_FALSE && correct > 1) {
                found.add("answers", "Faqat bitta javob to'g'ri bo'lishi mumkin.");
            }
        }

        private static final class Problems {

            private final ConstraintValidatorContext context;
            private boolean none = true;

            Problems(ConstraintValidatorContext context) {
                this.context = context;
            }

            void add(String field, String message) {
                none = false;
                context.buildConstraintViolationWithTemplate(message).addPropertyNode(field).addConstraintViolation();
            }

            void required(String field, String text) {
                if (text == null || text.isBlank()) {
                    add(field, REQUIRED);
                }
            }
        }
    }
}
