import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { schematicFrames } from "../../../apps/gym/src/schematics/frames.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const publicRoot = path.join(repoRoot, "apps/gym/public");
const schematicsRoot = path.join(publicRoot, "schematics");

const ENGLISH_TITLES: Readonly<Record<string, string>> = {
  "0001": "Static Neck Flexion and Extension",
  "0002": "Static Neck Side Flexion",
  "0004": "Seated Military Press",
  "0005": "Shoulder Shrugs",
  "0008": "Front Cable Raises",
  "0009": "Cable Shoulder Shrugs",
  "0012": "Seated dumbbell shoulder press",
  "0013": "Smith Machine Upright Row",
  "0014": "Upright Barbell Rows",
  "0015": "Upright Cable Row",
  "0016": "Dumbbell Upright Rows",
  "0017": "Bent-over Lateral Cable Raises",
  "0018": "Standing dumbbell lateral raise",
  "0019": "Ball Wall Circles",
  "0020": "Back Fly's with Exercise Band",
  "0021": "Flat Bench Leg Raises",
  "0022": "Smith Machine Rear Deltoid Row",
  "0023": "Prone rear-delt raise on a bench",
  "0024": "Rear Deltoid Row Dumbbell",
  "0025": "Seated cable row",
  "0026": "Reverse Grips Bent Over Barbell Rows",
  "0027": "Stationary Abdominal Draw In",
  "0028": "Rear Deltoid Row Barbell",
  "0029": "T-bar row",
  "0030": "Barbell Shrugs",
  "0031": "Incline Shoulder Press Dumbbell",
  "0032": "Bent-over dumbbell rear-delt raise",
  "0033": "Dumbbell front raise",
  "0034": "Internal Cable Rotation",
  "0035": "Seated Rear Lateral Cable Raise",
  "0037": "Side-lying one-arm lateral raise",
  "0038": "One Arm Dumbbell Shoulder Press",
  "0039": "One Arm Upright Row",
  "0041": "Smith Machine Shoulder Shrugs",
  "0042": "Barbell bench press",
  "0043": "Incline barbell bench press",
  "0044": "Incline Bench Press with Bands",
  "0045": "Bent Arm Pullover",
  "0046": "Dumbbell Bent Arm Pullover",
  "0047": "Pec deck",
  "0048": "Standing cable crossover",
  "0049": "Close Grip Barbell Bench Press",
  "0050": "Crossover with Bands",
  "0051": "Decline Barbell Bench Press",
  "0052": "Decline Dumbbell Bench Press",
  "0053": "Decline Dumbbell Fly's",
  "0054": "Dips",
  "0055": "Bench Press Dumbbell",
  "0056": "Flat dumbbell fly",
  "0057": "Flat Bench Cable Flys",
  "0058": "Barbell Front Raise and Pullover",
  "0059": "Hammer Grip Incline Bench Press",
  "0060": "Incline-bench cable fly",
  "0061": "Incline dumbbell press",
  "0062": "Incline Dumbbell Fly's",
  "0063": "Incline Fly's with a Twist",
  "0064": "Wide Grip Decline Barbell Pullover",
  "0066": "Hammer Strength chest press",
  "0067": "Barbell Neck Press",
  "0068": "One Arm Bench Press",
  "0069": "Bosu Ball Push Up",
  "0070": "One Arm Barbell Floor Press",
  "0071": "One Arm Flat Bench Fly’s",
  "0072": "One Armed Biased Push Up",
  "0075": "Push Up with Feet Elevated",
  "0076": "Push Ups with feet on exercise ball",
  "0077": "Push-up",
  "0078": "Smith bench press",
  "0079": "Straight Arm Dumbbell Pullover",
  "0080": "Incline Dumbbell Press",
  "0081": "Smith incline bench press",
  "0082": "Wide Grip Bench Press",
  "0083": "Wide Grip Decline Bench Press",
  "0085": "Decline Chest Press",
  "0086": "Body Row",
  "0087": "Assisted pull-up (gravitron)",
  "0090": "Narrow Parallel Grip Chin-ups",
  "0091": "Wide Grip Chin Up",
  "0092": "Cable straight-arm pullover",
  "0093": "Underhand Pull downs",
  "0094": "Upright Band Rows",
  "0095": "Underhand Pull down",
  "0096": "Close-grip lat pulldown",
  "0097": "Lat pulldown",
  "0098": "Pullover On Stability Ball With Weight",
  "0099": "Barbell Dead Lifts",
  "0100": "Smith Romanian deadlift",
  "0101": "Barbell Good Mornings",
  "0102": "Smith Machine Good Mornings",
  "0103": "Back extension",
  "0104": "Back Extension on Stability Ball",
  "0105": "Supermans",
  "0107": "Dumbbell Dead Lifts",
  "0109": "Bridging",
  "0111": "Body Leg Lifts",
  "0112": "One Legged Cable Kickback",
  "0113": "Side Plank",
  "0114": "Smith lunge",
  "0115": "Dumbbell Lunges",
  "0116": "Flutter Kicks",
  "0117": "Lying leg curl",
  "0118": "Barbell Romanian deadlift",
  "0119": "Seated leg curl",
  "0120": "Standing Leg Curls",
  "0121": "Walking Lunges",
  "0122": "Barbell back squat",
  "0123": "Hack squat",
  "0124": "Smith squat",
  "0125": "Hack Squat with barbell",
  "0126": "Smith Machine Hack Squat",
  "0127": "Leg press",
  "0128": "Rear Lunges with Barbell",
  "0129": "Rear Lunges with Dumbbell",
  "0130": "Squats using Dumbbells",
  "0131": "Side Squats with Barbell",
  "0132": "Single Leg Squat with Barbell",
  "0133": "Squat to Bench with Barbell",
  "0134": "Step Ups with Barbell",
  "0135": "Hip Adduction",
  "0136": "Squat to Bench with Dumbbells",
  "0137": "Step Ups with Dumbbells",
  "0138": "Front Squat with Barbell",
  "0139": "Front Squat to Bench with Barbells",
  "0140": "Iron Cross with Dumbbells",
  "0141": "Jefferson Squats with Barbell",
  "0142": "Leg extension",
  "0143": "Narrow Stance Leg Press",
  "0144": "Lying Squat",
  "0145": "Narrow Stance Hack Squats",
  "0146": "Narrow Stance Squat with Barbell",
  "0147": "Bulgarian split squat",
  "0148": "One Arm Snatch with Barbell",
  "0150": "One Arm Side Deadlift with Barbell",
  "0151": "Overhead Squat with Barbell",
  "0152": "Pile Squat with Dumbbell",
  "0154": "Speed Squats with Barbell",
  "0155": "Squats with Exercise Bands",
  "0156": "Hip abduction machine",
  "0157": "Hip adduction machine",
  "0158": "Weighted Sissy Squat with Weight Plate",
  "0160": "Wide Stance Squat with Barbell",
  "0161": "Zecher Squats",
  "0162": "Bench Dips",
  "0163": "Incline Pushdown with Cable",
  "0164": "Overhead cable rope extension",
  "0165": "Lying Tricep Extension with Cable",
  "0166": "One-arm cable pushdown",
  "0168": "Decline Close Grip Bench to Skull Crusher",
  "0169": "Decline Triceps Extension with Dumbbell",
  "0170": "Decline EZ Bar Triceps Extension with Barbell",
  "0171": "Tricep Dips using Machine",
  "0172": "Tricep Dips using Body Weight",
  "0173": "One Arm Triceps Extension with Dumbbell",
  "0174": "Incline Triceps Extension with Barbell",
  "0175": "JM Press",
  "0176": "Kneeling Triceps Concentration Extension with Cable",
  "0177": "Kneeling Triceps Extension with Cable",
  "0178": "Low Triceps Extension with Cable",
  "0179": "Lying Close-Grip Triceps Extension Behind the Head with Barbell",
  "0180": "Lying Close Grip Triceps Press to Chin with Barbell",
  "0181": "Lying dumbbell triceps extension",
  "0182": "Lying Triceps Extension Across Face with Dumbbell",
  "0183": "Lying Triceps Press with Barbell",
  "0184": "Lying Two Arm Triceps Extension with Dumbbell",
  "0185": "Old School Reverse Extensions",
  "0186": "Single Arm Pronated Triceps Extension with Dumbbell",
  "0187": "Single Arm Supinated Triceps Extension with Dumbbell",
  "0188": "Close Triceps Pushup",
  "0189": "Reverse Grip Triceps Pushdown",
  "0190": "Reverse Triceps Bench Press with Barbell",
  "0191": "Seated One Arm Triceps Extension with Dumbbell",
  "0192": "Seated Two-Arm Triceps Extension with Dumbbell",
  "0193": "Seated Overhead Triceps Extension with Barbell",
  "0194": "Seated Triceps Press with Dumbbell",
  "0195": "Smith Machine Close Grip Bench Press",
  "0196": "Bent-Over One Arm Triceps Extension with Dumbbell",
  "0197": "Bent-Over Two Arm Triceps Extension with Dumbbell",
  "0198": "Two-hand overhead dumbbell extension",
  "0199": "One Arm Low-Pulley Triceps Extension with Cable",
  "0200": "Standing one-arm overhead dumbbell extension",
  "0201": "Standing Overhead Triceps Extension with Barbell",
  "0202": "Standing Triceps Extension with Towel",
  "0203": "Tate Press with Dumbbell",
  "0204": "Triceps Kickback with Dumbbell",
  "0205": "Straight-bar pushdown",
  "0206": "Rope pushdown",
  "0207": "Triceps Pushdown with V Bar and Cable",
  "0208": "Weighted Ball Side Bend",
  "0209": "Incline Triceps Extensions with Dumbbell",
  "0210": "Triceps Extensions using Machine",
  "0211": "Standing barbell curl",
  "0212": "Cable curl, straight bar",
  "0213": "Alternating Hammer Curl with Dumbbell",
  "0214": "Alternating Incline Curl with Dumbbell",
  "0215": "Lying Incline Curl with Barbell",
  "0216": "Cable rope curl",
  "0217": "Preacher Curl with Cable",
  "0218": "Close Grip EZ Bar Curl with Barbell",
  "0219": "Close Grip Standing Biceps Curls with Barbell",
  "0220": "Concentration Curls with Dumbbell",
  "0221": "Cross Body Hammer Curl with Dumbbell",
  "0222": "Drag Curl with Barbell",
  "0223": "Alternating Bicep Curl with Dumbbell",
  "0224": "Standing dumbbell curl",
  "0225": "Dumbbell spider curl",
  "0226": "EZ Bar Curl with Barbell",
  "0227": "Hammer curl",
  "0228": "Flexor Incline Curls with Dumbbell",
  "0229": "High Cable Curls",
  "0231": "Incline dumbbell curl",
  "0232": "Lying Bicep Cable Curl",
  "0233": "Lying Close Grip Biceps Curls with Cable",
  "0234": "Lying High Bench Biceps Curl with Barbell",
  "0235": "Lying Supine Biceps Curl with Dumbbell",
  "0236": "Scott curl",
  "0237": "One Arm Preacher Curl with Dumbbell",
  "0238": "Overhead Curl with Cable",
  "0239": "Preacher Curl with Barbell",
  "0240": "Preacher Hammer Curl with Dumbbell",
  "0241": "Reverse Plate Curls with Weight",
  "0242": "Seated Close Grip Concentration Curls with Barbell",
  "0243": "Seated Bicep Curl with Dumbbell",
  "0244": "Seated Inner Biceps Curl with Dumbbell",
  "0245": "Spider Curl with Barbell",
  "0246": "Standing Inner Biceps Curl with Dumbbell",
  "0247": "One-arm cable curl",
  "0248": "Standing One Arm Curl Over Incline Bench with Dumbbell",
  "0249": "Two-Arm Preacher Curl with Dumbbell",
  "0250": "Wide Grip Standing Biceps Curl with Barbell",
  "0251": "Zottman Curl with Dumbbells",
  "0252": "Zottman Preacher Curl with Dumbbells",
  "0253": "Bicep Curl with Machine",
  "0254": "One Arm Bicep Curl with Olympic Bar or Barbell",
  "0255": "Biceps Curl Seated on Stability Ball with Dumbbell",
  "0256": "Biceps Curl Squat with Dumbbell",
  "0257": "Biceps Curl Reverse with Dumbbells",
  "0258": "One Arm Bicep Concentration on Stability Ball with Dumbbell",
  "0259": "Bicep Curl with Deadlift with Barbell",
  "0260": "Biceps Curl with Overhead Extension using Dumbbells on Stability Ball",
  "0261": "Quick Alternating Biceps Curls with Band",
  "0262": "Bicep Curl Lunge with Bowling Motion",
  "0263": "Bicep Curl on Stability Ball with Leg Raised",
  "0264": "Lateral Lunge with Bicep Curl with Dumbbell",
  "0265": "Forward Lunge with Bicep Curl using Dumbbell",
  "0266": "Step Up Single Leg Balance with Bicep Curl using Dumbbells",
  "0267": "Medicine Ball Biceps Curl on Stability Ball",
  "0268": "Stork Stance Bicep Curl with Dumbbells",
  "0269": "Biceps Curl V Sit on Dome with Dumbbells",
  "0270": "Ankle Circles",
  "0272": "Seated Calf Raise with Barbell",
  "0273": "Calves Press on Leg Machine",
  "0274": "Calf Raises with Band",
  "0275": "Donkey Calf Raises",
  "0276": "Seated One Leg Calf Raise with Dumbbell",
  "0277": "Knee Circles",
  "0278": "Rocking Standing Calf Raise with Barbell",
  "0279": "Seated Calf Raise using Machine",
  "0280": "Smith Machine Reverse Calf Raises",
  "0281": "Standing Barbell Calf Raise",
  "0282": "Standing Calf Raises using Machine",
  "0284": "Air Bike",
  "0285": "Ab Rollout with Barbell",
  "0286": "Ab Rollout on Knees with Barbell",
  "0287": "Bent Knee Hip Raise",
  "0288": "Seated Ab Crunch with Cable",
  "0289": "Cross Body Crunch",
  "0290": "Crunches with Legs on Stability Ball",
  "0291": "Crunch",
  "0292": "Decline Crunch",
  "0293": "Decline Oblique Crunch",
  "0294": "Side Bend with Dumbbell",
  "0295": "Stability Ball Abdominal Crunch",
  "0296": "Exercise Ball Pull In",
  "0298": "Barbell bent-over row",
};

const APP_TITLES: Readonly<Record<string, string>> = {
  "one-arm-dumbbell-row": "Тяга однієї гантелі під нахилом",
  "chest-supported-row": "Тяга гантелей на похилій лаві",
  "single-leg-rdl": "Румунська тяга на одній нозі",
  "one-arm-cable-lateral": "Відведення однією рукою в кросовері на середню дельту",
  "side-lying-lateral": "Відведення однією рукою лежачи",
  "reverse-pec-deck": "Зворотній метелик",
  "overhead-cable-rope": "Розгинання рук з канатом з-за голови",
};

const FOLDERS = ["everkinetic", "web", "wger", "app"] as const;

type Picture = {
  pictureId: string;
  title: string;
  files: string[];
};

function byPictureId(a: string, b: string): number {
  const aNumeric = /^\d{4}$/.test(a);
  const bNumeric = /^\d{4}$/.test(b);
  if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function picture(value: unknown): Picture {
  if (typeof value !== "object" || value === null) throw new Error("a picture must be an object");
  const record = value as Record<string, unknown>;
  const { pictureId, title, files } = record;
  if (typeof pictureId !== "string" || pictureId === "") throw new Error("pictureId must be a string");
  if (typeof title !== "string" || title === "") throw new Error(`${pictureId} title must be a string`);
  if (!Array.isArray(files) || files.some((file) => typeof file !== "string" || file === "")) {
    throw new Error(`${pictureId} files must be a list of paths`);
  }
  return { pictureId, title, files };
}

function readIndex(): Picture[] {
  const value: unknown = JSON.parse(readFileSync(path.join(repoRoot, "writer", "everkinetic-index.json"), "utf8"));
  if (typeof value !== "object" || value === null || !("pictures" in value)) {
    throw new Error("writer/everkinetic-index.json must be { pictures }");
  }
  const pictures = value.pictures;
  if (!Array.isArray(pictures)) throw new Error("writer/everkinetic-index.json pictures must be an array");
  return pictures.map(picture);
}

function shownPaths(pictureId: string): string[] {
  const frames = schematicFrames(pictureId);
  expect(frames, pictureId).not.toBeNull();
  if (frames === null) return [];
  return frames.end === null ? [frames.start] : [frames.start, frames.end];
}

it("lists every bundled schematic so the Writer can pick a drawing without scanning folders", () => {
  const pictures = readIndex();
  const expectedIds = [...Object.keys(ENGLISH_TITLES), ...Object.keys(APP_TITLES)].sort(byPictureId);
  expect(pictures.map((entry) => entry.pictureId)).toEqual(expectedIds);

  const onDisk = FOLDERS.flatMap((folder) =>
    readdirSync(path.join(schematicsRoot, folder))
      .filter((name) => name.endsWith(".svg") || name.endsWith(".png"))
      .map((name) => `/schematics/${folder}/${name}`),
  );
  const everkineticIds = new Set(
    onDisk.flatMap((file) => {
      const match = /^\/schematics\/everkinetic\/(\d{4})-/.exec(file);
      return match?.[1] === undefined ? [] : [match[1]];
    }),
  );
  const webFiles = onDisk.filter((file) => file.startsWith("/schematics/web/"));
  const wgerFiles = onDisk.filter((file) => file.startsWith("/schematics/wger/"));
  const appFiles = onDisk.filter((file) => file.startsWith("/schematics/app/"));
  expect(everkineticIds.size).toBe(269);
  expect(webFiles).toHaveLength(10);
  expect(wgerFiles).toHaveLength(2);
  expect(appFiles).toHaveLength(7);

  const alsoShownFromWeb = [...everkineticIds].filter((id) =>
    pictures.some(
      (entry) => entry.pictureId === id && entry.files.some((file) => file.startsWith("/schematics/web/")),
    ),
  );
  expect(alsoShownFromWeb).toEqual(["0244"]);
  expect(pictures).toHaveLength(everkineticIds.size + webFiles.length / 2 + wgerFiles.length / 2 + appFiles.length - alsoShownFromWeb.length);

  const framesSource = readFileSync(path.join(repoRoot, "apps/gym/src/schematics/frames.ts"), "utf8");
  for (const entry of pictures) {
    const expectedTitle = ENGLISH_TITLES[entry.pictureId] ?? APP_TITLES[entry.pictureId];
    expect(expectedTitle, entry.pictureId).toBeDefined();
    expect(entry.title, entry.pictureId).toBe(expectedTitle);
    if (APP_TITLES[entry.pictureId] !== undefined) expect(framesSource).toContain(entry.title);
    expect(entry.files, entry.pictureId).toEqual(shownPaths(entry.pictureId));
    for (const file of entry.files) {
      expect(file.startsWith("/schematics/"), file).toBe(true);
      expect(existsSync(path.join(publicRoot, file.slice(1))), file).toBe(true);
    }
  }

  const listed = new Set(pictures.flatMap((entry) => entry.files));
  const unlisted = onDisk.filter((file) => !listed.has(file)).sort();
  expect(unlisted, "0244 is indexed through its web PNGs; the lone tension SVG is not a frame schematicFrames shows").toEqual([
    "/schematics/everkinetic/0244-tension.svg",
  ]);

  expect(pictures.find((entry) => entry.pictureId === "0042")).toEqual({
    pictureId: "0042",
    title: "Barbell bench press",
    files: ["/schematics/everkinetic/0042-relaxation.svg", "/schematics/everkinetic/0042-tension.svg"],
  });
  expect(pictures.find((entry) => entry.pictureId === "0244")).toEqual({
    pictureId: "0244",
    title: "Seated Inner Biceps Curl with Dumbbell",
    files: [
      "/schematics/web/seated-inner-biceps-curl-with-dumbbell-1.png",
      "/schematics/web/seated-inner-biceps-curl-with-dumbbell-2.png",
    ],
  });
  expect(pictures.find((entry) => entry.pictureId === "one-arm-dumbbell-row")).toEqual({
    pictureId: "one-arm-dumbbell-row",
    title: "Тяга однієї гантелі під нахилом",
    files: ["/schematics/app/one-arm-dumbbell-row.png"],
  });
});
