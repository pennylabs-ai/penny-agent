import Penny
import Conformance.Wire

/-!
# Random conversations, as JSON lines

`lake exe traces <seed> <agents> <steps>` makes up agents and events and runs `Penny.step`. A
rendered core has to come to exactly the same states. Every line is one of

* `{"kind":"prelude", …}`: what Lean's own functions give for awkward arguments,
* `{"kind":"defaults", …}`: every structure with only its required fields given,
* `{"kind":"agent","agent":…,"problems":…}`: a new conversation starts,
* `{"kind":"resume","agent":…}`: the same conversation goes on with another version of its agent,
* `{"kind":"step","now":…,"event":…,"state":…,"missing":…,"pending":…}`: one step.

Events are chosen by looking at the state, so that most of them mean something, and the rest are
noise: ids that do not exist, notes about unknown facts, results that come twice. The random numbers
come from a generator of our own, so that a seed means the same in every version of Lean.
-/

open Penny Conformance
open Lean (Json)

deriving instance Wire for Item, Value, Trust, Test, Need, Piece, Work, How, Fact, Pace, Agent
deriving instance Wire for Input, Known, Run, Failure, Deed, Aside, Speaker, Hearing, Turn, Question, Note,
  Reading, Exchange, Suppose, Notes, Thought, Message, Prompt, Effect, State, Outcome, Event
deriving instance Inhabited for Trust, Reading

/-! ## Randomness -/

abbrev Gen := StateM Nat

/-- A number below `n` (0 if `n` is 0). -/
def below (n : Nat) : Gen Nat := do
  let x := ((← get) * 6364136223846793005 + 1442695040888963407) % 18446744073709551616
  set x
  return if n == 0 then 0 else (x / 4294967296) % n

/-- True in `n` of 100 cases. -/
def chance (n : Nat) : Gen Bool := return (← below 100) < n

def one [Inhabited α] (xs : List α) : Gen α := return xs[← below xs.length]?.getD default

/-- One of `xs`, or `other` when there is none. -/
def oneOf (xs : List α) (other : Gen α) : Gen α := do
  match xs[← below xs.length]? with
  | some x => return x
  | none => other

def many (most : Nat) (g : Gen α) : Gen (List α) := do
  let mut out := []
  for _ in [0:← below (most + 1)] do out := (← g) :: out
  return out

def maybe? (percent : Nat) (g : Gen α) : Gen (Option α) := do
  if ← chance percent then return some (← g) else return none

/-- Some of them, in order. -/
def some? (percent : Nat) (xs : List α) : Gen (List α) :=
  xs.filterMapM fun x => do if ← chance percent then return some x else return none

/-! ## Small worlds: few values, so that they often coincide, and all the awkward ones -/

def texts : List String :=
  ["", "", "", "0", "né", "日本", "😀 x", "forty two", "$&", "a\nb", "\"q\"", "{x}", "ok", "İ"]
def datas : List String := ["\"\"", "0", "null", "1", "\"é\"", "true", "false", "[]"]
def words : List String := ["yes", "no", "né", "ß", "日本", "😀", "i\u0307", "a", "aa", "0", "42"]

def number : Gen (Option Int) := maybe? 60 (one [0, 0, 1, -1, 2, 10, 9007199254740991])
def item : Gen Item := return { data := ← one datas, text := ← one texts, number := ← number }
def value : Gen Value :=
  return { data := ← one datas, text := ← one texts, number := ← number, items := [] }
/-- What an application supplies: now and then a list, whose texts are all different. -/
def supplied : Gen Value := do
  let v ← value
  if ← chance 60 then return v
  let mut items := []
  for _ in [0:← below 5] do
    let i ← item
    unless items.any (·.text == i.text) do items := i :: items
  return { v with items := items }

def utterance : Gen String :=
  return " ".intercalate ((← one words) :: (← many 4 (one words)))

/-! ## Agents -/

def names : List String := ["a", "b", "né", "日本", "😀", "f", "g", "h", "", "k", "l", "m"]

def test : Gen Test := do
  match ← below 10 with
  | 0 => return .is (← one datas)
  | 1 => return .isNot (← one datas)
  | 2 => return .atMost (← one [0, 1, -1])
  | 3 => return .atLeast (← one [0, 1, -1])
  | 4 | 5 => return .known
  | _ => return .holds

def lineOf (from_ : List String) (values : Nat) : Gen Line :=
  many 4 do
    if ← chance values then return .value (← many 1 (oneOf from_ (one names)))
    else return .words (← one texts)

/-- Application code, with every combination of its options. -/
def work (act : Bool) (wait done : Line) (changes : Option (List String)) : Gen How :=
  return .run { act := act, wait := wait, done := done, changes := changes
                tries := ← maybe? 40 (below 4), limit := ← maybe? 30 (one [1, 30, 3000, 60000]) }

/-- Any fact at all; most agents made of these have problems. -/
def wildFact (all : List String) (name : String) : Gen Fact := do
  let any := do if ← chance 90 then oneOf all (one names) else one names
  let need : Gen Need := return { fact := ← any, trust := ← one [.assumed, .heard, .verified], test := ← test }
  let needs ← many 2 (many 2 (many 2 need))
  let line := lineOf all 50
  let how : How ← match ← below 9 with
    | 0 => pure .ask
    | 1 => pure .infer
    | 2 => pure (.pick (← any))
    | 3 | 4 => work (← chance 50) (← line) (← line) (← maybe? 50 (many 2 any))
    | 5 => pure (.say (← line))
    | 6 => pure (.confirm (← line) (← chance 50))
    | 7 => pure (.know (← one texts))
    | _ => pure .given
  return { name := name, about := ← one texts, how := how, needs := needs,
           lasts := ← maybe? 20 (one [0, 10, 20000]), secret := ← chance 20 }

/-- The highest trust that a fact of this kind can have. -/
def trustOf (f : Fact) : Gen Trust := do
  match f.best with
  | .assumed => return .assumed
  | .heard => one [.assumed, .heard, .heard, .heard]
  | .verified => one [.assumed, .heard, .heard, .verified]

/-- A fact that can be learned, given the ones before it. -/
def tameFacts (before : List Fact) (name : String) : Gen (List Fact) := do
  let usable := before.filter fun f => match f.how with | .know _ => false | _ => true
  let need : Gen (Option Need) := do
    match usable[← below usable.length]? with
    | none => return none
    | some f =>
      return some { fact := f.name, trust := ← trustOf f, test := ← if ← chance 35 then test else pure .holds }
  let way : Gen Way := return (← need).toList ++ (← if ← chance 40 then need else pure none).toList
  let group : Gen (List Way) := do
    if ← chance 75 then return (← need).toList.map fun n => [n]
    return (← way) :: (← way) :: (← if ← chance 20 then way else pure []) :: []
  let needs := ((← many 3 group).map fun g => g.filter fun w => !w.isEmpty).filter fun g => !g.isEmpty
  let sure := needs.filterMap fun g => match g with | [[n]] => some n.fact | _ => none
  let line (extra : List String) : Gen Line := do
    if (sure ++ extra).isEmpty then return [.words (← one texts)] else lineOf (sure ++ extra) 50
  let asks := needs.flatten.flatten.filterMap fun n => match (before.find? fun f => f.name == n.fact).map Fact.how with
    | some .ask | some (.pick _) => some n.fact
    | _ => none
  let base : Fact := { name := name, about := ← one texts, how := .ask, needs := needs,
                       lasts := ← maybe? 15 (one [10, 5000, 60000]), secret := ← chance 15, chosen := ← chance 30 }
  let lists := before.filter fun f => match f.how with | .run _ | .given => true | _ => false
  match ← below 13 with
  | 0 | 1 => return [base]
  | 2 => return [{ base with how := .infer }]
  | 3 | 12 => match lists[← below lists.length]? with
    | some l => return [{ base with how := .pick l.name }]
    | none => return [{ base with how := .given, needs := [] }]
  | 4 => return [{ base with how := .given, needs := [] }]
  | 5 => return [{ base with how := .know (← one texts) }]
  | 6 | 7 =>
    return [{ base with how := ← work false (← line []) [] none }]
  | 8 => return [{ base with how := .say ((← line []) ++ [.words "."]) }]
  | _ =>
    -- Work, usually with a line that has to be agreed to.
    let changes ← maybe? 50 (some? 40 (before.map (·.name)))
    let done ← if ← chance 80 then line [name] else pure []
    let how ← work true (← line []) done changes
    if ← chance 25 then return [{ base with how := how }]
    let question := (← if ← chance 50 then line [] else pure []) ++ asks.map (fun n => Piece.value [n])
      ++ (if ← chance 60 then [Piece.words "?"] else [])
    let question := if question.isEmpty then [Piece.words "Shall I?"] else question
    let agreed : Fact :=
      { name := name ++ "Agreed", about := "yes", how := .confirm question (← chance 25), needs := needs }
    let trust ← one [Trust.heard, .heard, .heard, .verified]
    return [agreed, { base with how := how, needs := needs ++ [[[{ fact := agreed.name, trust := trust }]]] }]

def pace : Gen Pace :=
  return { first := ← one [0, 800, 5], again := ← one [0, 6000, 7], limit := ← one [15000, 15000, 30, 1, 0],
           quiet := ← one [0, 9000, 9000, 20], nudges := ← below 3 }

def agent : Gen Agent := do
  let wild ← chance 20
  let facts ← if wild then do
      let mut all := []
      -- Few, because planning in circles takes a time that is exponential in their number.
      for _ in [0:1 + (← below 4)] do all := (← one names) :: all
      all.mapM (wildFact all)
    else do
      let mut facts : List Fact := []
      for name in names.take (3 + (← below 8)) do facts := facts ++ (← tameFacts facts name)
      pure facts
  let all := facts.map (·.name)
  let goals := (facts.filter fun f => match f.how with | .run _ | .say _ => true | _ => false).map (·.name)
  let stray ← if wild then many 1 (one names) else pure []
  return { role := ← one texts, opening := ← one texts, facts := facts
           can := (← some? 85 goals) ++ (← some? 15 all) ++ stray
           always := (← some? 25 all) ++ stray
           guidance := ← many 2 (one texts), human := ← chance 50, bare := ← chance 50, pace := ← pace
           fillers := ← many 3 (one texts), fallback := ← one ["", "Pardon? é", "Again?"] }

/-- The next version of an agent: a fact is gone, or has become something else. -/
def revise (a : Agent) (s : State) : Gen Agent := do
  let all := a.facts.map (·.name)
  let busy := (s.question.toList.map (·.fact)) ++ s.runs.map (·.fact)
  let i := (all.findIdx? (· == (← oneOf busy (one names)))).getD (← below all.length)
  let other ← wildFact all ""
  -- A `pick` could close a circle.
  let how := match other.how with | .pick _ => .infer | how => how
  let gone ← chance 50
  return { a with facts := a.facts.zipIdx.filterMap fun (f, j) =>
    if j != i then some f else if gone then none else some { f with how := how, lasts := other.lasts } }

/-! ## Events -/

/-- Words the person has used, as a quote: the last ones, earlier ones, or none of theirs. -/
def quote (s : State) : Gen String := do
  let said := (s.talk.filter fun t => t.who == .person && !t.plain.isEmpty).map (·.plain)
  match ← below 10 with
  | 0 => one ["", "x", "yes no", " "]
  | 1 => one words
  | 2 | 3 => oneOf said (one words)
  | _ => match said.getLast? with
    | some plain => if ← chance 50 then return plain else oneOf (plain.splitOn " ") (one words)
    | none => one words

def note (a : Agent) (s : State) : Gen Note := do
  let notable := a.facts.filter fun f => match f.how with | .ask | .infer | .pick _ => true | _ => false
  let name ← match ← below 10 with
    | 0 => oneOf (a.facts.map (·.name)) (one names)
    | 1 | 2 | 3 => oneOf (notable.map (·.name)) (one names)
    | _ => oneOf (missing a s) (oneOf (notable.map (·.name)) (one names))
  let v ← supplied
  let v ← match (a.find name).map Fact.how with
    | some (.pick list) => do
      let items := ((look s.known list).map fun k => k.value.items).getD []
      pure { v with text := ← if ← chance 90 then oneOf (items.map (·.text)) (one texts) else one texts }
    | _ => pure v
  return { fact := name, value := v, quote := ← quote s }

/-- Something they can ask for, or that they want already. -/
def wish (a : Agent) (s : State) : Gen String := do
  match ← below 20 with
  | 0 => one names
  | n => oneOf (if n < 7 then s.wants else a.can) (one names)

def notes (a : Agent) (s : State) : Gen Notes := do
  let lookups := (a.facts.filter fun f => f.work.isSome && !f.acts).map (·.name)
  let suppose : Gen Suppose := return {
    fact := ← if ← chance 80 then oneOf lookups (one names) else oneOf (a.facts.map (·.name)) (one names)
    given := ← many 3 (note a s) }
  return {
    facts := ← many 4 (note a s)
    want := ← if ← chance (if s.wants.isEmpty then 85 else 20) then many 2 (wish a s) else pure []
    drop := ← if ← chance 6 then many 2 (oneOf s.wants (one names)) else pure []
    asked := ← match ← below 3 with
      | 0 => some? 60 (missing a s)
      | 1 => some? 30 (a.facts.map (·.name))
      | _ => many 1 (one names)
    suppose := ← if ← chance 20 then many 2 suppose else pure []
    wait := ← chance 8, human := ← chance 3, bye := ← chance 6
    faults := ← if ← chance 8 then many 2 (one texts) else pure [] }

def outcome : Gen Outcome := do
  match ← below 10 with
  | 0 | 1 => return .no (← one texts)
  | 2 => return .broke (← one texts)
  | _ => return .ok (← supplied)

def anyId (s : State) : Gen Nat := below (s.nextId + 2)

def said (s : State) : Gen Event := do
  let plain ← match s.thought.bind (·.guess) with
    | some guess => if ← chance 75 then pure guess else utterance
    | none => if ← chance 6 then pure "" else utterance
  let asked := (s.question.map (·.turn)).toList
  let seen ← if ← chance 15 then some <$> (if ← chance 60 then oneOf asked (anyId s) else anyId s) else pure none
  return .said (plain ++ (← one ["", "!", "…"])) plain seen

/-- Something the model, the host or the application might report at this moment. -/
def likely (a : Agent) (s : State) : Gen (List Event) := do
  let mut out := []
  if let some t := s.thought then
    unless t.noted do
      out := out ++ [.spoke t.id (← one texts), .noted t.id (← notes a s), .noted t.id (← notes a s)]
    out := out ++ [.thought t.id]
    if ← chance 10 then out := out ++ [.lost t.id (← chance 30)]
    if t.question.isSome && t.reading.isNone then
      let r ← one [Reading.yes, .yes, .yes, .no, .other]
      out := out ++ [.read t.id r, .read t.id r]
    if t.guess.isSome then out := out ++ [← said s, ← said s, .maybe "x" (t.guess.getD "")]
  for t in s.talk.filter (·.hearing == .saying) do
    let part := String.ofList (t.text.toList.take (1 + (← below t.text.length)))
    out := out ++ [.heard t.id, .heard t.id]
    if s.person || (← chance (if t.line.isSome then 40 else 15)) then out := out ++ [.cut t.id part, .cut t.id (if ← chance 50 then t.text else "")]
  for r in s.runs do out := out ++ [.ran r.id (← outcome)]
  if let some q := s.question then
    out := out ++ [.pressed (← chance 70) q.turn]
    unless q.replied s do out := out ++ [← said s, ← said s]
  if s.person then out := out ++ [← said s, ← said s]
  return out

def noise (a : Agent) (s : State) : Gen Event := do
  match ← below 14 with
  | 0 => return .speaking
  | 1 => do
    let plain ← if ← chance 10 then pure "" else utterance
    return .maybe (plain ++ "?") plain
  | 2 => return .pressed (← chance 50) (← anyId s)
  | 3 => return .heard (← anyId s)
  | 4 => return .cut (← anyId s) (← one texts)
  | 5 => return .spoke (← anyId s) (← one texts)
  | 6 => return .read (← anyId s) (← one [.yes, .no, .other])
  | 7 => return .noted (← anyId s) (← notes a s)
  | 8 => return .thought (← anyId s)
  | 9 => return .lost (← anyId s) (← chance 30)
  | 10 => return .ran (← anyId s) (← outcome)
  | 11 =>
    let name ← if ← chance 80 then oneOf (a.facts.map (·.name)) (one names) else one names
    return .told name (← maybe? 60 supplied)
  | 12 => if ← chance 80 then return .begin else return .gone
  | _ => return .tick

def event (a : Agent) (s : State) : Gen Event := do
  let givens := a.facts.filter fun f => f.how == .given && (look s.known f.name).isNone
  if !givens.isEmpty && (← chance 40) then
    return .told ((← oneOf (givens.map (·.name)) (pure ""))) (some (← supplied))
  match ← below 20 with
  | 0 | 1 => noise a s
  | 2 | 3 => said s
  | 4 => return .speaking
  | 5 => do
    let plain ← utterance
    return .maybe plain plain
  | 6 | 7 => return .tick
  | _ => oneOf (← likely a s) (do if ← chance 60 then said s else return .tick)

/-- Time mostly stands nearly still; a tick usually comes when it was asked for. -/
def later (s : State) (now : Nat) (e : Event) : Gen Nat := do
  let alarm := (s.out.filterMap fun x => match x with | .wake t => some t | _ => none).head?.getD now
  match e, ← below 20 with
  | .tick, n => return if n < 16 then max now alarm else now + n * 400
  | _, 0 => return now + (← one [5, 900, 7000, 16000])
  | _, 1 | _, 2 => return now
  | _, n => return now + n

/-! ## Output -/

def defaults : Json := Json.mkObj [
  ("kind", "defaults"),
  ("Item", wire ({ data := "d", text := "t" } : Item)),
  ("Value", wire ({ data := "d", text := "t" } : Value)),
  ("Need", wire ({ fact := "f" } : Need)),
  ("Work", wire ({} : Work)),
  ("Fact", wire ({ name := "n", about := "a", how := .ask } : Fact)),
  ("Pace", wire ({} : Pace)),
  ("Agent", wire ({ role := "r", facts := [] } : Agent)),
  ("Known", wire ({ fact := "f", value := { data := "d", text := "t" }, trust := .heard, since := 0 } : Known)),
  ("Run", wire ({ id := 0, fact := "f", inputs := [], since := 0 } : Run)),
  ("Failure", wire ({ id := 0, fact := "f", inputs := [], reason := "r" } : Failure)),
  ("Turn", wire ({ id := 0, who := .agent, text := "t" } : Turn)),
  ("Question", wire ({ turn := 0, text := "t", fact := "f", inputs := [] } : Question)),
  ("Note", wire ({ fact := "f", value := { data := "d", text := "t" } } : Note)),
  ("Notes", wire ({} : Notes)),
  ("Thought", wire ({ id := 0, since := 0 } : Thought)),
  ("State", wire ({} : State))]

/-- The functions that a rendered core has to bring along itself. -/
def prelude : List Json :=
  let case (name : String) (args : List Json) (value : Json) : Json :=
    Json.mkObj [("kind", "prelude"), ("name", name), ("args", Json.arr args.toArray), ("value", value)]
  let nats := [0, 1, 2, 7, 10, 9007199254740991]
  let strings := ["", " ", "a", "A", "aa", "aaa", "aba", "ab", "aabaaab", "aab", "İ", "é", "É", "日本", "本", "😀", "a😀b", "$&", "\\n"]
  (nats.flatMap fun a => nats.flatMap fun b =>
      [case "div" [wire a, wire b] (wire (a / b)), case "mod" [wire a, wire b] (wire (a % b))])
    ++ (strings.flatMap fun a => strings.map fun b => case "has" [wire a, wire b] (wire (Text.has a b)))
    ++ (strings.flatMap fun a => strings.map fun b => case "split" [wire a, wire b] (wire (a.splitOn b)))
    ++ (nats.map fun n => case "takeSmall" [wire nats, wire n] (wire (nats.takeWhile fun x => x < n)))

def main (args : List String) : IO Unit := do
  let [seed, agents, steps] := (args.filterMap (·.toNat?)) | throw (IO.userError "usage: <seed> <agents> <steps>")
  let out ← IO.getStdout
  let say (j : Json) : IO Unit := out.putStrLn j.compress
  prelude.forM say
  say defaults
  let mut g := seed
  for _ in [0:agents] do
    let (first, g') := agent.run g
    g := g'
    let mut a := first
    say (Json.mkObj [("kind", "agent"), ("agent", wire a), ("problems", wire a.problems)])
    let mut s : State := {}
    let mut now := 1000
    for _ in [0:steps] do
      let (next, g₁) := (maybe? 1 (revise a s)).run g
      g := g₁
      if let some next := next then
        a := next
        say (Json.mkObj [("kind", "resume"), ("agent", wire a)])
      let ((now', e), g') := (do let e ← event a s; return (← later s now e, e) : Gen _).run g
      g := g'
      now := now'
      s := step a now e s
      say (Json.mkObj [("kind", "step"), ("now", wire now), ("event", wire e), ("state", wire s),
        ("missing", wire (missing a s)), ("pending", wire (pending a s))])
      -- A little while after the end, to see that nothing more happens.
      if s.over && (← pure (now % 4 == 0)) then break
