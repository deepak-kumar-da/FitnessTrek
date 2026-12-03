from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class WorkoutCatalogEntry:
    name: str
    category: str
    met: float
    is_popular: bool = False

    def to_row(self) -> dict[str, object]:
        return {
            "name": self.name,
            "category": self.category,
            "met": self.met,
            "is_popular": self.is_popular,
        }


# Activities and MET values sourced from the public Ainsworth Compendium of Physical Activities.
WORKOUT_CATALOG_ACTIVITIES: tuple[WorkoutCatalogEntry, ...] = (
    # Running
    WorkoutCatalogEntry("Jogging / walking mix", "Running", 6.0, is_popular=True),
    WorkoutCatalogEntry("Jogging in place", "Running", 8.0),
    WorkoutCatalogEntry("Running, 4 mph (15 min/mile)", "Running", 6.0),
    WorkoutCatalogEntry("Running, 5 mph (12 min/mile)", "Running", 8.3, is_popular=True),
    WorkoutCatalogEntry("Running, 6 mph (10 min/mile)", "Running", 9.8, is_popular=True),
    WorkoutCatalogEntry("Running, 7 mph (8.5 min/mile)", "Running", 11.0),
    WorkoutCatalogEntry("Running, 8 mph (7.5 min/mile)", "Running", 11.8),
    WorkoutCatalogEntry("Running, 9 mph (6.5 min/mile)", "Running", 12.8),
    WorkoutCatalogEntry("Running, trail / cross country", "Running", 9.5),
    WorkoutCatalogEntry("Running, stairs / uphill", "Running", 15.0),
    WorkoutCatalogEntry("Sprint intervals / track sprints", "Running", 12.0),
    # Walking
    WorkoutCatalogEntry("Walking, slow (2.0 mph)", "Walking", 2.8),
    WorkoutCatalogEntry("Walking, moderate (3.0 mph)", "Walking", 3.5, is_popular=True),
    WorkoutCatalogEntry("Walking, brisk (3.5 mph)", "Walking", 4.3, is_popular=True),
    WorkoutCatalogEntry("Walking, very brisk (4.0 mph)", "Walking", 5.0),
    WorkoutCatalogEntry("Walking, uphill (3.5 mph, 5% grade)", "Walking", 5.3),
    WorkoutCatalogEntry("Walking, steep uphill", "Walking", 6.0),
    WorkoutCatalogEntry("Walking the dog", "Walking", 3.0),
    WorkoutCatalogEntry("Race walking", "Walking", 6.5),
    # Cycling
    WorkoutCatalogEntry("Cycling, leisure (<10 mph)", "Cycling", 4.0),
    WorkoutCatalogEntry("Cycling, light (10-11.9 mph)", "Cycling", 6.8),
    WorkoutCatalogEntry("Cycling, moderate (12-13.9 mph)", "Cycling", 8.0, is_popular=True),
    WorkoutCatalogEntry("Cycling, vigorous (14-15.9 mph)", "Cycling", 10.0),
    WorkoutCatalogEntry("Cycling, racing (16-19 mph)", "Cycling", 12.0),
    WorkoutCatalogEntry("Cycling, mountain biking", "Cycling", 8.5),
    WorkoutCatalogEntry("Stationary bike, light effort", "Cycling", 4.8),
    WorkoutCatalogEntry("Stationary bike, moderate effort", "Cycling", 6.8, is_popular=True),
    WorkoutCatalogEntry("Stationary bike, vigorous effort", "Cycling", 8.8),
    WorkoutCatalogEntry("Spinning / indoor cycling class", "Cycling", 8.5, is_popular=True),
    # Strength & Conditioning
    WorkoutCatalogEntry("Weight lifting, light/moderate", "Strength & Conditioning", 3.5),
    WorkoutCatalogEntry("Weight lifting, vigorous", "Strength & Conditioning", 6.0, is_popular=True),
    WorkoutCatalogEntry("Bodyweight calisthenics, moderate", "Strength & Conditioning", 3.8, is_popular=True),
    WorkoutCatalogEntry("Bodyweight calisthenics, vigorous", "Strength & Conditioning", 8.0),
    WorkoutCatalogEntry("Circuit training, moderate", "Strength & Conditioning", 4.3),
    WorkoutCatalogEntry("Circuit training, vigorous", "Strength & Conditioning", 8.0, is_popular=True),
    WorkoutCatalogEntry("Kettlebell training", "Strength & Conditioning", 7.5),
    WorkoutCatalogEntry("Resistance band workout", "Strength & Conditioning", 3.5),
    WorkoutCatalogEntry("Core & abdominal workout", "Strength & Conditioning", 3.8),
    WorkoutCatalogEntry("Push-ups, pull-ups, sit-ups vigorous", "Strength & Conditioning", 8.0),
    WorkoutCatalogEntry("Deadlifts, squats & barbell training", "Strength & Conditioning", 6.0),
    # HIIT & Cardio
    WorkoutCatalogEntry("Jump rope, slow pace", "HIIT & Cardio", 8.8),
    WorkoutCatalogEntry("Jump rope, moderate pace", "HIIT & Cardio", 11.8, is_popular=True),
    WorkoutCatalogEntry("HIIT / Tabata intervals", "HIIT & Cardio", 9.5, is_popular=True),
    WorkoutCatalogEntry("Elliptical trainer, moderate", "HIIT & Cardio", 5.0, is_popular=True),
    WorkoutCatalogEntry("Elliptical trainer, vigorous", "HIIT & Cardio", 7.0),
    WorkoutCatalogEntry("Rowing machine, moderate", "HIIT & Cardio", 7.0, is_popular=True),
    WorkoutCatalogEntry("Rowing machine, vigorous", "HIIT & Cardio", 8.5),
    WorkoutCatalogEntry("Stair climber / step mill", "HIIT & Cardio", 9.0),
    WorkoutCatalogEntry("Step aerobics, high impact", "HIIT & Cardio", 7.3),
    WorkoutCatalogEntry("Low-impact cardio aerobics", "HIIT & Cardio", 5.0),
    WorkoutCatalogEntry("Kickboxing / cardio boxing", "HIIT & Cardio", 7.8),
    WorkoutCatalogEntry("Shadow boxing", "HIIT & Cardio", 5.5),
    WorkoutCatalogEntry("Battle ropes / sled push", "HIIT & Cardio", 8.5),
    # Swimming
    WorkoutCatalogEntry("Swimming, leisurely / recreational", "Swimming", 6.0),
    WorkoutCatalogEntry("Swimming, freestyle laps moderate", "Swimming", 8.3, is_popular=True),
    WorkoutCatalogEntry("Swimming, freestyle laps vigorous", "Swimming", 9.8),
    WorkoutCatalogEntry("Swimming, breaststroke recreational", "Swimming", 5.3),
    WorkoutCatalogEntry("Swimming, backstroke recreational", "Swimming", 4.8),
    WorkoutCatalogEntry("Water aerobics / aqua fit", "Swimming", 5.5),
    WorkoutCatalogEntry("Treading water, moderate", "Swimming", 3.5),
    # Yoga & Flexibility
    WorkoutCatalogEntry("Hatha yoga", "Yoga & Flexibility", 2.5, is_popular=True),
    WorkoutCatalogEntry("Vinyasa / power yoga", "Yoga & Flexibility", 4.0, is_popular=True),
    WorkoutCatalogEntry("Surya namaskar / sun salutations", "Yoga & Flexibility", 3.8),
    WorkoutCatalogEntry("Pilates, mat class", "Yoga & Flexibility", 3.0, is_popular=True),
    WorkoutCatalogEntry("Stretching, gentle mobility", "Yoga & Flexibility", 2.3),
    WorkoutCatalogEntry("Tai chi / qi gong", "Yoga & Flexibility", 3.0),
    # Sports
    WorkoutCatalogEntry("Basketball, full game", "Sports", 8.0, is_popular=True),
    WorkoutCatalogEntry("Basketball, shooting baskets", "Sports", 4.5),
    WorkoutCatalogEntry("Badminton, social / casual", "Sports", 5.5, is_popular=True),
    WorkoutCatalogEntry("Badminton, competitive singles", "Sports", 7.0),
    WorkoutCatalogEntry("Tennis, singles", "Sports", 8.0, is_popular=True),
    WorkoutCatalogEntry("Tennis, doubles", "Sports", 6.0),
    WorkoutCatalogEntry("Table tennis / ping pong", "Sports", 4.0),
    WorkoutCatalogEntry("Soccer / football, casual", "Sports", 7.0),
    WorkoutCatalogEntry("Soccer / football, competitive", "Sports", 10.0),
    WorkoutCatalogEntry("Cricket, batting and bowling", "Sports", 4.8),
    WorkoutCatalogEntry("Volleyball, non-competitive", "Sports", 4.0),
    WorkoutCatalogEntry("Volleyball, competitive gym", "Sports", 6.0),
    WorkoutCatalogEntry("Squash / racquetball", "Sports", 7.3),
    WorkoutCatalogEntry("Martial arts (karate, judo, taekwondo)", "Sports", 10.3),
    WorkoutCatalogEntry("Golf, walking and carrying clubs", "Sports", 4.3),
    # Dance
    WorkoutCatalogEntry("Zumba / Latin dance cardio", "Dance", 7.3, is_popular=True),
    WorkoutCatalogEntry("Aerobic dance, high impact", "Dance", 7.3),
    WorkoutCatalogEntry("Hip-hop / street dance", "Dance", 5.0),
    WorkoutCatalogEntry("Ballet / modern dance", "Dance", 4.8),
    WorkoutCatalogEntry("Ballroom dancing, slow", "Dance", 3.0),
    WorkoutCatalogEntry("Bhangra / energetic folk dance", "Dance", 6.5),
    # Hiking & Outdoor
    WorkoutCatalogEntry("Hiking, cross country", "Hiking & Outdoor", 6.0, is_popular=True),
    WorkoutCatalogEntry("Backpacking with pack", "Hiking & Outdoor", 7.0),
    WorkoutCatalogEntry("Rock climbing, ascending", "Hiking & Outdoor", 8.0),
    WorkoutCatalogEntry("Kayaking, moderate effort", "Hiking & Outdoor", 5.0),
    WorkoutCatalogEntry("Canoeing, leisurely", "Hiking & Outdoor", 3.5),
    WorkoutCatalogEntry("Stand-up paddleboarding", "Hiking & Outdoor", 6.0),
    WorkoutCatalogEntry("Skateboarding", "Hiking & Outdoor", 5.0),
    # Winter & Skates
    WorkoutCatalogEntry("Roller skating / inline skating", "Winter & Skates", 7.0),
    WorkoutCatalogEntry("Ice skating, moderate", "Winter & Skates", 5.5),
    WorkoutCatalogEntry("Cross-country skiing, moderate", "Winter & Skates", 9.0),
    WorkoutCatalogEntry("Downhill skiing, moderate", "Winter & Skates", 5.3),
    WorkoutCatalogEntry("Snowboarding, moderate", "Winter & Skates", 5.3),
    # Daily & Home
    WorkoutCatalogEntry("Gardening / yard work, moderate", "Daily & Home", 3.8),
    WorkoutCatalogEntry("Mowing lawn, push mower", "Daily & Home", 5.0),
    WorkoutCatalogEntry("Housecleaning / vacuuming", "Daily & Home", 3.3),
    WorkoutCatalogEntry("Carrying groceries upstairs", "Daily & Home", 7.5),
    WorkoutCatalogEntry("Active play with children, vigorous", "Daily & Home", 5.8),
)


def render_workout_catalog_sql(entries: tuple[WorkoutCatalogEntry, ...] = WORKOUT_CATALOG_ACTIVITIES) -> str:
    """Renders an idempotent SQL seed script for public.workout_catalog."""
    rows_sql: list[str] = []
    for entry in entries:
        escaped_name = entry.name.replace("'", "''")
        escaped_category = entry.category.replace("'", "''")
        popular_literal = "true" if entry.is_popular else "false"
        rows_sql.append(
            f"  ('{escaped_name}', '{escaped_category}', {entry.met:.2f}, {popular_literal})"
        )

    values_block = ",\n".join(rows_sql)
    return (
        "-- FitnessTrek Phase 4: Idempotent MET Compendium Workout Catalog Seed\n"
        f"-- Contains {len(entries)} activities sourced from the public Ainsworth MET Compendium.\n\n"
        "insert into public.workout_catalog (name, category, met, is_popular)\n"
        "values\n"
        f"{values_block}\n"
        "on conflict (name) do update\n"
        "set category = excluded.category,\n"
        "    met = excluded.met,\n"
        "    is_popular = excluded.is_popular;\n"
    )
