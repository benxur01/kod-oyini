package uz.kodoyini.game;

public enum GameStatus {
    LOBBY, COUNTDOWN, QUESTION, GRADING, REVEAL, SCOREBOARD, PODIUM, FINISHED;

    /** Savol ochilgan, natijasi hali chiqmagan. */
    public boolean isAnswering() {
        return this == QUESTION || this == GRADING;
    }
}
