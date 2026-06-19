const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// API Gateway status
app.get('/', (req, res) => {
    res.json({ message: "Welcome to Muscle Mates Fitness Node.js API Gateway" });
});

// Proxy ML Pose Prediction to Python Microservice
app.post('/api/predict_pose', async (req, res) => {
    try {
        const pythonResponse = await axios.post('http://127.0.0.1:8000/api/predict_pose', req.body);
        res.json(pythonResponse.data);
    } catch (error) {
        console.error("Error communicating with Python ML Service:", error.message);
        // Fallback dummy response if Python backend is not running
        res.status(503).json({
            exercise: req.body.exercise_type || "Unknown",
            confidence: 0.0,
            is_correct: false,
            feedback: "Error: Python ML Service unavailable."
        });
    }
});

// Helper to query Gemini API from backend securely
async function generateWithGemini(prompt) {
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
    if (!GEMINI_API_KEY) {
        console.log("No backend GEMINI_API_KEY found. Using rule-based generator.");
        return null;
    }
    try {
        const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
        const response = await axios.post(url, {
            contents: [
                {
                    role: 'user',
                    parts: [{ text: prompt }]
                }
            ],
            generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 2000
            }
        });
        
        const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) return null;
        
        let cleanedText = text.trim();
        cleanedText = cleanedText.replace(/^```json\s*/i, '');
        cleanedText = cleanedText.replace(/\s*```$/i, '');
        cleanedText = cleanedText.trim();
        
        return JSON.parse(cleanedText);
    } catch (error) {
        console.error("Gemini API backend error:", error.message);
        return null;
    }
}

// AI Generation - Workout (Fully aligned with DailyPlan Flutter Model)
app.post('/api/generate_workout', async (req, res) => {
    const preferences = req.body;
    const goal = (preferences.goal || "").toLowerCase();
    const experience = (preferences.experienceLevel || "").toLowerCase();
    
    // 1. Try to generate securely with Gemini on the backend first
    const prompt = `
Generate a 1-week workout plan for a user with the following details:
- Weight: ${preferences.weight ?? 'N/A'} ${preferences.weightUnit ?? 'kg'}
- Height: ${preferences.height ?? 'N/A'} cm
- Age: ${preferences.age ?? 'N/A'}
- Gender: ${preferences.gender ?? 'N/A'}
- Goal: ${preferences.goal ?? 'General Fitness'}
- Experience Level: ${preferences.experienceLevel ?? 'Beginner'}
- Specialty: ${preferences.specialty ?? 'N/A'}

Return the plan as a valid JSON object with the following structure:
{
  "plan": [
    {
      "day": "Day 1",
      "focus": "Cardio & Lower Body",
      "exercises": [
        {"name": "Treadmill Walk", "sets": 1, "reps": null, "duration": "30 mins"},
        {"name": "Squats", "sets": 3, "reps": "10", "duration": null}
      ],
      "warmUp": "5 mins light cardio",
      "coolDown": "5 mins stretching",
      "notes": "Focus on form"
    }
  ]
}
Ensure the response is ONLY valid JSON with no extra text or markdown. Include all 7 days (Day 1 to Day 7).
`;
    
    const geminiPlan = await generateWithGemini(prompt);
    if (geminiPlan && geminiPlan.plan && Array.isArray(geminiPlan.plan)) {
        console.log("Workout generated successfully using Gemini backend API.");
        return res.json(geminiPlan);
    }

    // 2. Local Fallback Generator (Produces exact 7-day Flutter structure)
    console.log("Using local rule-based workout fallback...");
    let plan = [];
    
    if (goal.includes("muscle") || goal.includes("strength") || goal.includes("bulk")) {
        plan = [
            {
                day: "Day 1",
                focus: "Push Day (Chest & Shoulders)",
                warmUp: "10 mins dynamic chest and shoulder stretches",
                coolDown: "5 mins deep chest wall stretch",
                notes: "Rest 90s between sets. Push for progressive overload.",
                exercises: [
                    { name: "Incline Dumbbell Press", sets: 4, reps: "10", duration: null },
                    { name: "Push-ups", sets: 3, reps: "15", duration: null },
                    { name: "Overhead Dumbbell Press", sets: 3, reps: "12", duration: null }
                ]
            },
            {
                day: "Day 2",
                focus: "Pull Day (Back & Biceps)",
                warmUp: "10 mins arm circles and light resistance band lat pull-downs",
                coolDown: "5 mins child's pose lat stretch",
                notes: "Maintain neutral spine throughout rows.",
                exercises: [
                    { name: "Pull-ups", sets: 4, reps: "8", duration: null },
                    { name: "Dumbbell Bicep Curls", sets: 3, reps: "12", duration: null },
                    { name: "Bent-over Rows", sets: 3, reps: "10", duration: null }
                ]
            },
            {
                day: "Day 3",
                focus: "Active Recovery (Mobility)",
                warmUp: "5 mins breathing",
                coolDown: "5 mins meditation",
                notes: "Focus on joint health and stretching.",
                exercises: [
                    { name: "Yoga Session", sets: 1, reps: null, duration: "30 mins" },
                    { name: "Foam Rolling", sets: 1, reps: null, duration: "15 mins" }
                ]
            },
            {
                day: "Day 4",
                focus: "Leg Day (Quads & Glutes)",
                warmUp: "10 mins bodyweight squats and hip openers",
                coolDown: "5 mins hamstring stretch",
                notes: "Keep chest tall during squat depth.",
                exercises: [
                    { name: "Dumbbell Squats", sets: 4, reps: "12", duration: null },
                    { name: "Walking Lunges", sets: 3, reps: "10 per leg", duration: null },
                    { name: "Glute Bridges", sets: 3, reps: "15", duration: null }
                ]
            },
            {
                day: "Day 5",
                focus: "Core & Arms",
                warmUp: "5 mins torso twists",
                coolDown: "5 mins oblique stretching",
                notes: "Keep abdominal wall tightly engaged.",
                exercises: [
                    { name: "Tricep Overhead Extensions", sets: 3, reps: "12", duration: null },
                    { name: "Hammer Curls", sets: 3, reps: "12", duration: null },
                    { name: "Plank Hold", sets: 3, reps: null, duration: "60 secs" }
                ]
            },
            {
                day: "Day 6",
                focus: "HIIT Conditioning",
                warmUp: "5 mins jumping jacks",
                coolDown: "5 mins recovery walking",
                notes: "Push maximum cardiovascular output.",
                exercises: [
                    { name: "Burpees", sets: 3, reps: "10", duration: null },
                    { name: "Mountain Climbers", sets: 3, reps: "20", duration: null },
                    { name: "Kettlebell Swings", sets: 3, reps: "15", duration: null }
                ]
            },
            {
                day: "Day 7",
                focus: "Full Rest Day",
                warmUp: "None",
                coolDown: "None",
                notes: "Hydrate, sleep well, and let muscles rebuild.",
                exercises: [
                    { name: "Resting", sets: null, reps: null, duration: "24 hours" }
                ]
            }
        ];
    } else {
        // Fat loss / General Fitness Fallback
        plan = [
            {
                day: "Day 1",
                focus: "HIIT Conditioning",
                warmUp: "5 mins high knees and jumping jacks",
                coolDown: "5 mins slow walk",
                notes: "Keep intensity elevated with minimal rest.",
                exercises: [
                    { name: "Burpees", sets: 3, reps: "12", duration: null },
                    { name: "Bodyweight Squats", sets: 3, reps: "20", duration: null },
                    { name: "Jumping Jacks", sets: 3, reps: "30", duration: null }
                ]
            },
            {
                day: "Day 2",
                focus: "Core & Stability",
                warmUp: "5 mins dynamic twists",
                coolDown: "5 mins cat-cow stretch",
                notes: "Focus on muscular endurance.",
                exercises: [
                    { name: "Plank", sets: 3, reps: null, duration: "45 secs" },
                    { name: "Bicycle Crunches", sets: 3, reps: "20", duration: null },
                    { name: "Superman Hold", sets: 3, reps: null, duration: "30 secs" }
                ]
            },
            {
                day: "Day 3",
                focus: "LISS Cardio",
                warmUp: "5 mins joint rotations",
                coolDown: "5 mins calf stretch",
                notes: "Keep heart rate in fat-burning zone (60-70%).",
                exercises: [
                    { name: "Brisk Walk or Jog", sets: 1, reps: null, duration: "40 mins" }
                ]
            },
            {
                day: "Day 4",
                focus: "Lower Body Conditioning",
                warmUp: "10 mins leg swings",
                coolDown: "5 mins quad stretch",
                notes: "Keep weight centered in feet.",
                exercises: [
                    { name: "Alternating Lunges", sets: 3, reps: "12 per side", duration: null },
                    { name: "Glute Bridges", sets: 3, reps: "20", duration: null },
                    { name: "Calf Raises", sets: 3, reps: "25", duration: null }
                ]
            },
            {
                day: "Day 5",
                focus: "Upper Body Endurance",
                warmUp: "5 mins arm swings",
                coolDown: "5 mins shoulder stretches",
                notes: "Keep elbows tucked in during push-ups.",
                exercises: [
                    { name: "Kneeling Push-ups", sets: 3, reps: "12", duration: null },
                    { name: "Dumbbell Rows", sets: 3, reps: "15", duration: null },
                    { name: "Plank shoulder taps", sets: 3, reps: "20", duration: null }
                ]
            },
            {
                day: "Day 6",
                focus: "Active Recovery (Yoga)",
                warmUp: "5 mins breathing exercises",
                coolDown: "5 mins quiet meditation",
                notes: "Breathe deeply through all yoga postures.",
                exercises: [
                    { name: "Vinyasa Yoga Flow", sets: 1, reps: null, duration: "30 mins" }
                ]
            },
            {
                day: "Day 7",
                focus: "Full Rest Day",
                warmUp: "None",
                coolDown: "None",
                notes: "Refuel and hydrate.",
                exercises: [
                    { name: "Resting", sets: null, reps: null, duration: "24 hours" }
                ]
            }
        ];
    }
    
    res.json({ plan });
});

// AI Generation - Diet (Fully aligned with DailyMeal Flutter Model)
app.post('/api/generate_diet', async (req, res) => {
    const preferences = req.body;
    const goal = (preferences.goal || "").toLowerCase();
    
    // 1. Try to generate securely with Gemini on the backend first
    const prompt = `
Generate a 1-week diet plan for a user with the following details:
- Weight: ${preferences.weight ?? 'N/A'} ${preferences.weightUnit ?? 'kg'}
- Height: ${preferences.height ?? 'N/A'} cm
- Age: ${preferences.age ?? 'N/A'}
- Gender: ${preferences.gender ?? 'N/A'}
- Goal: ${preferences.goal ?? 'General Health'}
- Experience Level: ${preferences.experienceLevel ?? 'Beginner'}
- Specialty: ${preferences.specialty ?? 'N/A'}

Return the plan as a valid JSON object with the following structure:
{
  "plan": [
    {
      "day": "Day 1",
      "meals": [
        {
          "name": "Breakfast",
          "time": "8:00 AM",
          "calories": "300",
          "description": "Oatmeal with fruits"
        },
        {
          "name": "Lunch",
          "time": "1:00 PM",
          "calories": "500",
          "description": "Grilled chicken salad"
        },
        {
          "name": "Dinner",
          "time": "7:00 PM",
          "calories": "400",
          "description": "Salmon with veggies"
        }
      ],
      "notes": "Stay hydrated"
    }
  ]
}
Ensure the response is ONLY valid JSON with no extra text or markdown. Include all 7 days (Day 1 to Day 7).
`;
    
    const geminiDiet = await generateWithGemini(prompt);
    if (geminiDiet && geminiDiet.plan && Array.isArray(geminiDiet.plan)) {
        console.log("Diet generated successfully using Gemini backend API.");
        return res.json(geminiDiet);
    }

    // 2. Local Fallback Generator
    console.log("Using local rule-based diet fallback...");
    let plan = [];
    
    const calories = (goal.includes("gain") || goal.includes("bulk")) ? "2800" : "1900";
    const breakfastDesc = (goal.includes("gain") || goal.includes("bulk")) 
        ? "4 scrambled eggs, 3 slices of whole wheat toast, 1 banana, and a glass of whole milk."
        : "3 egg whites, 1 whole egg scrambled, 1 slice of whole wheat toast, half an avocado.";
        
    const lunchDesc = (goal.includes("gain") || goal.includes("bulk"))
        ? "250g grilled chicken breast, 1.5 cups brown rice, 1 cup steamed broccoli, and olive oil."
        : "150g grilled chicken breast, 1 cup mixed leafy greens, cucumbers, tomatoes, and low-fat vinaigrette.";

    const dinnerDesc = (goal.includes("gain") || goal.includes("bulk"))
        ? "200g grilled salmon fillet, 1 large baked sweet potato, asparagus spears, and mixed nuts."
        : "150g grilled salmon fillet, roasted asparagus, and a small side salad.";

    for (let i = 1; i <= 7; i++) {
        plan.push({
            day: `Day ${i}`,
            notes: "Drink at least 3 liters of water today. Avoid liquid sugars and processed fats.",
            meals: [
                {
                    name: "Breakfast",
                    time: "8:00 AM",
                    calories: (parseInt(calories) * 0.3).toString(),
                    description: breakfastDesc
                },
                {
                    name: "Lunch",
                    time: "1:00 PM",
                    calories: (parseInt(calories) * 0.4).toString(),
                    description: lunchDesc
                },
                {
                    name: "Dinner",
                    time: "7:00 PM",
                    calories: (parseInt(calories) * 0.3).toString(),
                    description: dinnerDesc
                }
            ]
        });
    }
    
    res.json({ plan });
});

// AI Adaptation - Workout by Mood (Exposes the optional premium Daily Mood Selector)
app.post('/api/adapt_workout_by_mood', async (req, res) => {
    const { daily_plan, mood, goal } = req.body;
    
    if (!daily_plan) {
        return res.status(400).json({ error: "Missing daily_plan parameter" });
    }

    const lowerMood = (mood || "Good").toLowerCase();
    const lowerGoal = (goal || "General Fitness").toLowerCase();

    // 1. Try secure backend Gemini generation first!
    const prompt = `
You are an expert AI fitness coach. I want you to modify the following scheduled daily workout plan to match the user's current energy state/mood: "${mood}".
The user's overall category is: "${goal}".

Here is the scheduled plan:
${JSON.stringify(daily_plan, null, 2)}

Instructions:
1. Keep the number of exercises exactly the same.
2. Keep the exercises highly targeted toward the primary goal "${goal}" (e.g., Weight Loss / Muscle Gain).
3. Modify the specific exercise variations, sets, reps, and warm-up/cool-down details based on the mood:
   - If "Tired" or "Stressed": Swap high-impact or heavy movements for lower-impact, restorative, or bodyweight variations. Reduce sets slightly, double the rest timer.
   - If "Energetic": Keep the exercises but increase reps/sets by 20% or add an intense challenge variation.
   - If "Good": Keep the exercises and sets/reps as-is.
4. Update the "notes" to give a highly motivational, specific coaching tip based on their energy.

Return ONLY a valid JSON object matching the DailyPlan structure:
{
  "day": "Day 1",
  "focus": "...",
  "exercises": [
    {"name": "...", "sets": 3, "reps": "...", "duration": "..."}
  ],
  "warmUp": "...",
  "coolDown": "...",
  "notes": "..."
}
Ensure the output is ONLY valid raw JSON with no Markdown wrappers or extra characters.
`;

    const geminiAdapted = await generateWithGemini(prompt);
    if (geminiAdapted && geminiAdapted.exercises && Array.isArray(geminiAdapted.exercises)) {
        console.log("Workout adapted successfully using Gemini backend API.");
        return res.json(geminiAdapted);
    }

    // 2. Local Fallback Adapter
    console.log("Using local rule-based workout adapter fallback...");
    let adapted = { ...daily_plan };
    
    if (daily_plan.exercises && Array.isArray(daily_plan.exercises)) {
        adapted.exercises = daily_plan.exercises.map(ex => {
            let name = ex.name || "Exercise";
            let reps = ex.reps;
            let sets = ex.sets;
            let duration = ex.duration;

            if (lowerMood === "tired" || lowerMood === "stressed") {
                // Swap to low-impact recovery versions
                if (name.toLowerCase().includes("burpee")) {
                    name = "Stepping Jacks (Low Impact)";
                    reps = "15";
                    duration = null;
                } else if (name.toLowerCase().includes("jump squat") || name.toLowerCase().includes("squat jump")) {
                    name = "Bodyweight Squats (Controlled)";
                    reps = "12";
                    duration = null;
                } else if (name.toLowerCase().includes("push-up") || name.toLowerCase().includes("pushup")) {
                    name = "Kneeling Push-ups";
                    reps = "10";
                    duration = null;
                } else if (name.toLowerCase().includes("lunge")) {
                    name = "Static Lunges (Supported)";
                    reps = "8 per leg";
                    duration = null;
                } else if (name.toLowerCase().includes("treadmill") || name.toLowerCase().includes("run")) {
                    name = "Power Walking";
                    duration = "20 mins";
                    reps = null;
                }
                
                if (sets && sets > 2) {
                    sets -= 1; // Reduce sets by 1 for tired users
                }
            } else if (lowerMood === "energetic") {
                // Boost sets/reps
                if (sets) {
                    sets += 1;
                }
                if (reps && !isNaN(reps)) {
                    reps = (parseInt(reps) + 4).toString();
                }
            }
            return { name, sets, reps, duration };
        });
    }

    if (lowerMood === "tired" || lowerMood === "stressed") {
        adapted.notes = `Adapted for low energy: We've modified today's ${goal} exercises to lower impact variations so you can keep moving safely. Focus on breathing and form!`;
        adapted.warmUp = "5 mins gentle dynamic mobility stretching";
        adapted.coolDown = "5 mins restorative deep muscle stretches";
    } else if (lowerMood === "energetic") {
        adapted.notes = `High energy boost! We've increased your volume by adding sets/reps. You're feeling strong today—push hard!`;
    } else {
        adapted.notes = `Balanced day! Enjoy your standard scheduled workout. Stay focused!`;
    }

    res.json(adapted);
});



app.listen(PORT, () => {
    console.log(`Node.js API Gateway running on http://localhost:${PORT}`);
});
