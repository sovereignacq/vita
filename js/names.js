// Names and heritage for Sterling's citizens (§34 Faces / Population). One seeded draw decides a person's heritage,
// and the heritage shapes their first name (by sex), surname, skin range, and hair — so a name, a face, and a body
// belong to the same person. Port Sterling is a mixed city: about one in six people carry a name from another
// heritage than their looks suggest (mixed families, marriage, adoption), and unisex names are used by anyone.
// Uniqueness: the generator never hands out a full name that is already taken (households share surnames on purpose).

// Heritage groups: weight in the city, skin-tone range (index into SKIN_TONES), hair colour weights.
export const HERITAGE = {
  black: { w: .27, skin: [6, 11], hair: { black: 8, dkbrown: 3 } },
  white: { w: .32, skin: [0, 4], hair: { black: 1, dkbrown: 4, brown: 4, ltbrown: 3, blond: 3, red: 1 } },
  latino: { w: .2, skin: [2, 8], hair: { black: 6, dkbrown: 5, brown: 2 } },
  eastasian: { w: .08, skin: [1, 5], hair: { black: 9, dkbrown: 2 } },
  southasian: { w: .06, skin: [4, 9], hair: { black: 9, dkbrown: 2 } },
  mideast: { w: .07, skin: [2, 7], hair: { black: 7, dkbrown: 4, brown: 1 } },
};
// twelve tones across the human range, lightest → deepest
export const SKIN_TONES = ['#f6dcc8', '#efcfb3', '#e5bf9d', '#d9ab84', '#c99670', '#b9825c', '#a66f4a', '#93603f', '#7d5034', '#68412a', '#533320', '#3f2617'];
export const HAIR_COLS = { black: '#14100e', dkbrown: '#2e1f15', brown: '#5a3a22', ltbrown: '#8a6040', blond: '#cfa968', red: '#9c3f24' };
// ancestry weights for the face generator (human.js reads look.anc when present)
export const ANC = { black: { african: .85, asian: 0, caucasian: .15 }, white: { african: 0, asian: .03, caucasian: .97 }, latino: { african: .15, asian: .15, caucasian: .7 },
  eastasian: { african: 0, asian: .92, caucasian: .08 }, southasian: { african: .1, asian: .35, caucasian: .55 }, mideast: { african: .05, asian: .1, caucasian: .85 } };

const F = {
  black: ['Aaliyah', 'Keisha', 'Imani', 'Jada', 'Ebony', 'Monique', 'Tasha', 'Nia', 'Kiara', 'Destiny', 'Shanice', 'Tamika', 'Aisha', 'Zuri', 'Ayana', 'Brianna', 'Danielle', 'Gabrielle', 'Janelle', 'Kendra', 'Latoya', 'Maya', 'Nala', 'Raven', 'Simone', 'Tiana', 'Yolanda', 'Amara', 'Chanel', 'Dominique', 'Erica', 'Faith', 'Gloria', 'Harmony', 'India', 'Jasmine', 'Kayla', 'Lauryn', 'Makayla', 'Naomi', 'Octavia', 'Precious', 'Regina', 'Sade', 'Trinity', 'Vanessa', 'Whitney', 'Zora', 'Bernice', 'Cora'],
  white: ['Hannah', 'Grace', 'Erin', 'Ruth', 'Tess', 'Ivy', 'Emily', 'Sarah', 'Megan', 'Katie', 'Lauren', 'Abigail', 'Molly', 'Claire', 'Rachel', 'Anna', 'Caitlin', 'Heather', 'Jennifer', 'Kristen', 'Lindsay', 'Madison', 'Nora', 'Olivia', 'Paige', 'Rebecca', 'Shannon', 'Taylor', 'Victoria', 'Allison', 'Brooke', 'Colleen', 'Diane', 'Eleanor', 'Fiona', 'Gwen', 'Holly', 'Isabel', 'Julia', 'Kathleen', 'Leah', 'Margaret', 'Natalie', 'Patricia', 'Sienna', 'Theresa', 'Wendy', 'Bridget', 'Carol', 'Dorothy'],
  latino: ['Sofia', 'Rosa', 'Camila', 'Lucia', 'Ana', 'Valentina', 'Isabella', 'Gabriela', 'Daniela', 'Mariana', 'Ximena', 'Paola', 'Alejandra', 'Carmen', 'Elena', 'Guadalupe', 'Itzel', 'Juliana', 'Luz', 'Marisol', 'Natalia', 'Pilar', 'Raquel', 'Teresa', 'Yesenia', 'Adriana', 'Beatriz', 'Catalina', 'Dulce', 'Esperanza', 'Fernanda', 'Graciela', 'Inés', 'Josefina', 'Leticia', 'Maribel', 'Noemí', 'Rocío', 'Selena', 'Veronica'],
  eastasian: ['Mei', 'Lin', 'Yuki', 'Hana', 'Ji-woo', 'Min-ji', 'Xiu', 'Ying', 'Aiko', 'Haruka', 'Seo-yeon', 'Lan', 'Mai', 'Naomi', 'Ruo', 'Sakura', 'Thuy', 'Yuna', 'Hye-jin', 'Linh', 'Akemi', 'Chun', 'Eun-ji', 'Fang', 'Kaori', 'Mika', 'Ngoc', 'Rin', 'Soo-ah', 'Wen'],
  southasian: ['Priya', 'Ananya', 'Deepa', 'Kavya', 'Nisha', 'Riya', 'Sunita', 'Aisha', 'Divya', 'Isha', 'Meera', 'Pooja', 'Sana', 'Tara', 'Zara', 'Anjali', 'Fatima', 'Lakshmi', 'Neha', 'Shreya', 'Asha', 'Farah', 'Gita', 'Jaya', 'Kiran'],
  mideast: ['Yara', 'Nadia', 'Layla', 'Leila', 'Mariam', 'Noor', 'Rania', 'Salma', 'Amira', 'Dalia', 'Hala', 'Jana', 'Lina', 'Maya', 'Rana', 'Samira', 'Yasmin', 'Zeina', 'Farida', 'Huda', 'Lubna', 'Nour', 'Reem', 'Sahar', 'Tala'],
};
const MA = {
  black: ['Marcus', 'Jamal', 'Darnell', 'Malik', 'Terrell', 'Andre', 'Isaiah', 'Reggie', 'Dre', 'Tyrone', 'DeShawn', 'Jerome', 'Kwame', 'Lamar', 'Maurice', 'Nathaniel', 'Otis', 'Quincy', 'Rashad', 'Andrew', 'Cedric', 'Darius', 'Elijah', 'Frederick', 'Garrett', 'Hakeem', 'Jalen', 'Kareem', 'Lionel', 'Marvin', 'Nnamdi', 'Omari', 'Percy', 'Roland', 'Solomon', 'Terrence', 'Vernon', 'Wendell', 'Xavier', 'Zeke', 'Calvin', 'Desmond', 'Ellis', 'Floyd', 'Grady', 'Isaac', 'Jabari', 'Kofi', 'Leon', 'Moses'],
  white: ['Tom', 'Kevin', 'Brian', 'Owen', 'Cole', 'Eli', 'Gus', 'Theo', 'Nate', 'Paulie', 'Connor', 'Dylan', 'Ethan', 'Frank', 'Gavin', 'Henry', 'Jack', 'Kyle', 'Liam', 'Matthew', 'Neil', 'Patrick', 'Ryan', 'Sean', 'Tyler', 'Walter', 'Adam', 'Bradley', 'Craig', 'Dennis', 'Edward', 'Gregory', 'Harold', 'Jacob', 'Keith', 'Logan', 'Mitchell', 'Nolan', 'Peter', 'Russell', 'Scott', 'Travis', 'Wyatt', 'Aidan', 'Brendan', 'Declan', 'Finn', 'Graham', 'Hugh', 'Ian'],
  latino: ['Luis', 'Carlos', 'Hector', 'Rafael', 'Mateo', 'Victor', 'Javier', 'Diego', 'Alejandro', 'Fernando', 'Gustavo', 'Ignacio', 'Jorge', 'Manuel', 'Miguel', 'Pablo', 'Ricardo', 'Santiago', 'Tomás', 'Eduardo', 'Arturo', 'Benito', 'César', 'Emilio', 'Francisco', 'Guillermo', 'Hugo', 'Joaquín', 'Lorenzo', 'Marco', 'Nicolás', 'Octavio', 'Ramón', 'Salvador', 'Raúl', 'Andrés', 'Bruno', 'Cristian', 'Esteban', 'Julio'],
  eastasian: ['Wei', 'Kenji', 'Hiro', 'Min-jun', 'Jun', 'Tao', 'Hao', 'Daichi', 'Seung', 'Kai', 'Bao', 'Chen', 'Dong', 'Haruto', 'Jae', 'Kazuo', 'Long', 'Ming', 'Ren', 'Shin', 'Takeshi', 'Tuan', 'Yong', 'Hyun', 'Akira', 'Duc', 'Feng', 'Jin', 'Minh', 'Sung'],
  southasian: ['Arjun', 'Rohan', 'Vikram', 'Sanjay', 'Raj', 'Amit', 'Dev', 'Imran', 'Karan', 'Nikhil', 'Pranav', 'Rahul', 'Sameer', 'Tariq', 'Vivek', 'Aditya', 'Bilal', 'Faisal', 'Harish', 'Kabir', 'Manish', 'Naveen', 'Ravi', 'Suresh', 'Yusuf'],
  mideast: ['Omar', 'Felix', 'Karim', 'Ahmad', 'Hassan', 'Khalil', 'Nabil', 'Rami', 'Samir', 'Tarek', 'Youssef', 'Ziad', 'Adel', 'Bashir', 'Fadi', 'Hadi', 'Jamil', 'Majid', 'Nader', 'Rashid', 'Sami', 'Walid', 'Yasser', 'Elias', 'George'],
};
// unisex names: anyone can carry them
const UNI = ['Sam', 'Devon', 'Jordan', 'Alex', 'Taylor', 'Morgan', 'Casey', 'Jamie', 'Riley', 'Avery', 'Quinn', 'Reese', 'Rowan', 'Kendall', 'Skyler', 'Drew', 'Robin', 'Charlie', 'Emerson', 'Sasha', 'Frankie', 'Kim', 'June', 'Wren', 'Bri', 'Remy', 'Jesse', 'Blair', 'Parker', 'Sage'];
const L = {
  black: ['Washington', 'Johnson', 'Brooks', 'Carter', 'Greene', 'Jackson', 'Robinson', 'Harris', 'Coleman', 'Jenkins', 'Banks', 'Freeman', 'Mitchell', 'Booker', 'Dawson', 'Ellison', 'Fletcher', 'Gaines', 'Haynes', 'Jefferson', 'Lacy', 'Mosley', 'Okafor', 'Owusu', 'Mensah', 'Pryor', 'Randolph', 'Simmons', 'Tolliver', 'Whitfield', 'Wilkins', 'Abernathy', 'Battle', 'Crawford', 'Dixon', 'Gilliam', 'Holloway', 'Ingram', 'Lockhart', 'Merriweather', 'Nwosu', 'Pettiford', 'Rucker', 'Stallworth', 'Toussaint', 'Vance', 'Wade', 'Adeyemi', 'Boateng', 'Chukwu'],
  white: ['Kowalski', 'Sullivan', 'Novak', 'Thompson', 'Bell', 'Murphy', 'Byrne', 'Walsh', 'Fisher', 'Price', 'Russo', 'Dubois', 'Lewis', 'Anderson', 'Becker', 'Callahan', 'Doyle', 'Ericksen', 'Fitzgerald', 'Gallagher', 'Hoffman', 'Jansen', 'Keller', 'Larkin', 'McCarthy', 'Nolan', "O'Brien", 'Petrov', 'Quinlan', 'Reilly', 'Schmidt', 'Taggart', 'Ulrich', 'Vogel', 'Wozniak', 'Yates', 'Zielinski', 'Brennan', 'Carlson', 'Donnelly', 'Esposito', 'Fontaine', 'Grabowski', 'Hartley', 'Lindqvist', 'Marino', 'Novotny', 'Olsen', 'Pulaski', 'Romano'],
  latino: ['Reyes', 'Hernandez', 'Moreno', 'Ortiz', 'Castillo', 'Santos', 'Mendez', 'Garcia', 'Lopez', 'Martinez', 'Rodriguez', 'Gonzalez', 'Perez', 'Sanchez', 'Ramirez', 'Torres', 'Flores', 'Rivera', 'Gomez', 'Diaz', 'Cruz', 'Morales', 'Gutierrez', 'Chavez', 'Ramos', 'Vargas', 'Castro', 'Ruiz', 'Alvarez', 'Mendoza', 'Aguilar', 'Delgado', 'Estrada', 'Fuentes', 'Guerrero', 'Ibarra', 'Juarez', 'Lozano', 'Navarro', 'Ochoa'],
  eastasian: ['Nguyen', 'Kim', 'Chen', 'Wang', 'Li', 'Zhang', 'Liu', 'Park', 'Lee', 'Choi', 'Tanaka', 'Sato', 'Suzuki', 'Watanabe', 'Tran', 'Pham', 'Huang', 'Zhao', 'Wu', 'Yamamoto', 'Kang', 'Jung', 'Lim', 'Ho', 'Le', 'Vo', 'Nakamura', 'Ito', 'Shin', 'Han'],
  southasian: ['Patel', 'Shah', 'Singh', 'Kumar', 'Sharma', 'Gupta', 'Desai', 'Mehta', 'Rao', 'Iyer', 'Reddy', 'Khan', 'Chowdhury', 'Bose', 'Kapoor', 'Malhotra', 'Nair', 'Pillai', 'Joshi', 'Verma', 'Ahmed', 'Siddiqui', 'Qureshi', 'Banerjee', 'Menon'],
  mideast: ['Haddad', 'Khoury', 'Nasser', 'Saleh', 'Hamdan', 'Aziz', 'Farah', 'Mansour', 'Rahman', 'Darwish', 'Ibrahim', 'Jaber', 'Karam', 'Masri', 'Najjar', 'Qasim', 'Sabbagh', 'Shalhoub', 'Tannous', 'Yassin', 'Bitar', 'Daher', 'Fakhoury', 'Habib', 'Issa'],
};
const FEM_SET = new Set(Object.values(F).flat()), MALE_SET = new Set(Object.values(MA).flat()), UNI_SET = new Set(UNI);
// 'f' | 'm' | 'u' (unisex) — used by the validator and the tests
export function firstNameSex(n) { if (UNI_SET.has(n)) return 'u'; if (FEM_SET.has(n) && !MALE_SET.has(n)) return 'f'; if (MALE_SET.has(n) && !FEM_SET.has(n)) return 'm'; return 'u'; }
export function surnameHeritage(s) { for (const k in L) if (L[k].includes(s)) return k; return null; }

const pickW = (r, obj) => { let tot = 0; for (const k in obj) tot += obj[k]; let x = r() * tot; for (const k in obj) { x -= obj[k]; if (x <= 0) return k; } return Object.keys(obj)[0]; };
export function pickHeritage(r) { const w = {}; for (const k in HERITAGE) w[k] = HERITAGE[k].w; return pickW(r, w); }
export function skinFor(her, r) { const [a, b] = HERITAGE[her].skin; return SKIN_TONES[Math.min(11, a + Math.floor(r() * (b - a + 1)))]; }
export function hairFor(her, r) { return HAIR_COLS[pickW(r, HERITAGE[her].hair)]; }

// A registry of names in use, so no two unrelated people carry the same full name.
export class NameBook {
  constructor() { this.used = new Set(); }
  has(n) { return this.used.has(n); }
  take(n) { this.used.add(n); return n; }
  release(n) { this.used.delete(n); }
  // first name by sex + heritage (a few unisex); surname by heritage, or the one given (households share it)
  make(r, her, fem, surname = null) {
    const cross = r() < .16 ? pickHeritage(r) : her; // mixed families and adoption: the name's heritage is not always the face's
    const sur = surname || L[cross][(r() * L[cross].length) | 0];
    for (let k = 0; k < 60; k++) {
      const pool = r() < .1 ? UNI : (fem ? F : MA)[k < 30 ? cross : pickHeritage(r)];
      const n = pool[(r() * pool.length) | 0] + ' ' + (k < 40 || surname ? sur : L[pickHeritage(r)][(r() * 25) | 0]);
      if (!this.used.has(n)) return this.take(n);
    }
    // the pools are large; this only runs if a household surname is exhausted — add a middle initial
    const n = (fem ? F : MA)[her][(r() * 20) | 0] + ' ' + 'ABCDEFGHJKLMNPRSTW'[(r() * 18) | 0] + '. ' + sur; return this.take(n);
  }
}
