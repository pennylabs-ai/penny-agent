import Penny.Proofs.Evidence

/-!
# The model cannot be made to tell what it was never told

These theorems are about how words are made, at any moment of any conversation. The prompt is made
from what the engine remembers, and it is the same whatever the secret values in there are. Besides
values the engine remembers texts, and it makes these itself in three ways: from the results of
what-ifs, from the lines that it says, and from what it has to remark on a note of the model. No
secret value makes a difference to the first two, and the third is made from the note and the
configuration alone (`mistakes_kept` in `Words.lean`). What the person says, and what application code
gives as a reason, is passed on as it is. And the prompt is the same, letter for letter, if every
reference text whose needs are not met is empty.
-/

namespace Penny

/-! ## Secret values -/

/-- Other values in place of the secret ones. All that has to stay is what the engine goes by: which
of them are the same, and which of the limits in the configuration they meet. -/
structure Disguise (a : Agent) where
  swap : String → Value → Value
  plain : ∀ fact v, a.isSecret fact = false → swap fact v = v
  same : ∀ fact v w, (swap fact v).data = (swap fact w).data ↔ v.data = w.data
  limits : ∀ f ∈ a.facts, ∀ group ∈ f.allNeeds, ∀ way ∈ group, ∀ n ∈ way, ∀ v,
    n.test.passes (swap n.fact v) = n.test.passes v

variable {a : Agent}

def Input.wear (d : Disguise a) (i : Input) : Input := { i with value := d.swap i.fact i.value }

def Known.wear (d : Disguise a) (k : Known) : Known :=
  { k with value := d.swap k.fact k.value, inputs := k.inputs.map (Input.wear d) }

def Run.wear (d : Disguise a) (r : Run) : Run :=
  { r with inputs := r.inputs.map (Input.wear d), roots := r.roots.map (Input.wear d) }

def Failure.wear (d : Disguise a) (x : Failure) : Failure :=
  { x with inputs := x.inputs.map (Input.wear d), roots := x.roots.map (Input.wear d) }

def Deed.wear (d : Disguise a) (x : Deed) : Deed :=
  { x with value := d.swap x.fact x.value, inputs := x.inputs.map (Input.wear d) }

def Question.wear (d : Disguise a) (q : Question) : Question :=
  { q with inputs := q.inputs.map (Input.wear d), roots := q.roots.map (Input.wear d) }

def Turn.wear (d : Disguise a) (t : Turn) : Turn :=
  { t with inputs := t.inputs.map (Input.wear d), roots := t.roots.map (Input.wear d) }

def Aside.wear (d : Disguise a) (x : Aside) : Aside :=
  { x with inputs := x.inputs.map (Input.wear d) }

def Note.wear (d : Disguise a) (n : Note) : Note := { n with value := d.swap n.fact n.value }

def Notes.wear (d : Disguise a) (n : Notes) : Notes :=
  { n with
    facts := n.facts.map (Note.wear d)
    suppose := n.suppose.map fun x => { x with given := x.given.map (Note.wear d) } }

def Thought.wear (d : Disguise a) (t : Thought) : Thought :=
  { t with question := t.question.map (Question.wear d), notes := t.notes.map (Notes.wear d) }

/-- Everything that the engine remembers, with other secrets, wherever there is a value. The texts
stay as they are. -/
def State.wear (d : Disguise a) (s : State) : State :=
  { s with
    known := s.known.map (Known.wear d)
    runs := s.runs.map (Run.wear d)
    failures := s.failures.map (Failure.wear d)
    deeds := s.deeds.map (Deed.wear d)
    asides := s.asides.map (Aside.wear d)
    talk := s.talk.map (Turn.wear d)
    receipts := s.receipts.map (Turn.wear d)
    thought := s.thought.map (Thought.wear d)
    question := s.question.map (Question.wear d)
    asked := s.asked.map (Question.wear d)
    declined := s.declined.map (Question.wear d)
    recheck := s.recheck.map (Input.wear d) }

section
variable (d : Disguise a)

theorem swap_same (fact : String) (v w : Value) :
    ((d.swap fact v).data == (d.swap fact w).data) = (v.data == w.data) := by
  rw [Bool.eq_iff_iff]; simp [d.same]

theorem any_same {α : Type} {p q : α → Bool} : ∀ {l : List α}, (∀ x ∈ l, p x = q x) →
    l.any p = l.any q
  | [], _ => rfl
  | x :: rest, h => by
    rw [List.any_cons, List.any_cons, h x (by simp), any_same fun y hy => h y (by simp [hy])]

theorem all_same {α : Type} {p q : α → Bool} : ∀ {l : List α}, (∀ x ∈ l, p x = q x) →
    l.all p = l.all q
  | [], _ => rfl
  | x :: rest, h => by
    rw [List.all_cons, List.all_cons, h x (by simp), all_same fun y hy => h y (by simp [hy])]

theorem filterMap_same {α β : Type} {g h : α → Option β} : ∀ {l : List α}, (∀ x ∈ l, g x = h x) →
    l.filterMap g = l.filterMap h
  | [], _ => rfl
  | x :: rest, same => by
    rw [List.filterMap_cons, List.filterMap_cons, same x (by simp),
      filterMap_same fun y hy => same y (by simp [hy])]

theorem look_name {known : List Known} {fact : String} {k : Known} (h : look known fact = some k) :
    k.fact = fact := (look_mem h).2

theorem alive_wear (known : List Known) : ∀ (fuel : Nat) (fact : String),
    alive fuel (known.map (Known.wear d)) fact = (alive fuel known fact).map (Known.wear d) := by
  intro fuel
  induction fuel with
  | zero => intro fact; rfl
  | succ fuel ih =>
    intro fact
    unfold alive
    rw [List.find?_map]
    have : ((fun k : Known => k.fact == fact) ∘ Known.wear d) = fun k => k.fact == fact := rfl
    rw [this]
    cases known.find? fun k => k.fact == fact with
    | none => rfl
    | some k =>
      have go : ∀ b c : Bool, b = c → (if b = true then some (k.wear d) else none)
          = (if c = true then some k else none).map (Known.wear d) := by
        rintro b _ rfl; split <;> rfl
      refine go _ _ ?_
      change (!k.spent && (k.inputs.map (Input.wear d)).all fun i =>
        match alive fuel (known.map (Known.wear d)) i.fact with
        | some x => x.value.data == i.value.data
        | none => k.firm) = _
      rw [List.all_map]
      congr 1
      refine all_same fun i _ => ?_
      dsimp only [Function.comp, Input.wear]
      rw [ih]
      cases below : alive fuel known i.fact with
      | none => rfl
      | some x =>
        have name : x.fact = i.fact := by simpa using List.find?_some (alive_find below)
        dsimp only [Option.map_some, Known.wear]
        rw [name, swap_same]

theorem look_wear (known : List Known) (fact : String) :
    look (known.map (Known.wear d)) fact = (look known fact).map (Known.wear d) := by
  unfold look; rw [List.length_map]; exact alive_wear d known _ fact

/-- Some fact of the agent needs this. -/
def Agent.needs (a : Agent) (n : Need) : Prop :=
  ∃ f ∈ a.facts, ∃ group ∈ f.allNeeds, ∃ way ∈ group, n ∈ way

theorem holds_wear (known : List Known) {n : Need} (needed : a.needs n) :
    n.holds (known.map (Known.wear d)) = n.holds known := by
  obtain ⟨f, hf, group, hg, way, hw, hn⟩ := needed
  unfold Need.holds
  rw [look_wear]
  cases looked : look known n.fact with
  | none => rfl
  | some k =>
    dsimp only [Option.map_some, Known.wear]
    rw [look_name looked, d.limits f hf group hg way hw n hn]

theorem ready_wear (known : List Known) {f : Fact} (mem : f ∈ a.facts) :
    f.ready (known.map (Known.wear d)) = f.ready known :=
  all_same fun group hg => any_same fun way hw => all_same fun _ hn =>
    holds_wear d known ⟨f, mem, group, hg, way, hw, hn⟩

theorem current_wear (known : List Known) (inputs : List Input) :
    current (inputs.map (Input.wear d)) (known.map (Known.wear d)) = current inputs known := by
  unfold current
  rw [List.all_map]
  refine all_same fun i _ => ?_
  dsimp only [Function.comp, Input.wear]
  rw [look_wear]
  cases looked : look known i.fact with
  | none => rfl
  | some k =>
    dsimp only [Option.map_some, Known.wear]
    rw [look_name looked, swap_same]

theorem factHolds_wear (s : State) {f : Fact} (mem : f ∈ a.facts) : f.holds (s.wear d) = f.holds s := by
  unfold Fact.holds State.wear
  dsimp only
  rw [look_wear, ready_wear d _ mem]
  split <;> simp

theorem lasting_wear (inputs : List Input) :
    lasting a (inputs.map (Input.wear d)) = (lasting a inputs).map (Input.wear d) := by
  unfold lasting; rw [List.filter_map]; rfl

theorem refusedLine_wear (s : State) (f : Fact) : refusedLine a f (s.wear d) = refusedLine a f s := by
  unfold refusedLine State.wear
  dsimp only
  rw [List.any_map]
  refine any_same fun q _ => ?_
  dsimp only [Function.comp, Question.wear]
  rw [lasting_wear, current_wear]

theorem wornLine_wear (s : State) (f : Fact) : wornLine a f (s.wear d) = wornLine a f s := by
  unfold wornLine State.wear
  dsimp only
  rw [List.filter_map, List.length_map]
  have : ((fun q : Question => q.fact == f.name
      && current (lasting a q.roots) (s.known.map (Known.wear d))) ∘ Question.wear d)
        = fun q => q.fact == f.name && current (lasting a q.roots) s.known := by
    funext q; dsimp only [Function.comp, Question.wear]; rw [lasting_wear, current_wear]
  rw [this]

theorem lapsed_wear (known : List Known) (f : Fact) :
    f.lapsed (known.map (Known.wear d)) = f.lapsed known := by
  unfold Fact.lapsed
  rw [List.find?_map, show ((fun k : Known => k.fact == f.name) ∘ Known.wear d)
    = fun k => k.fact == f.name from rfl]
  cases known.find? fun k => k.fact == f.name with
  | none => rfl
  | some k =>
    simp only [Option.map_some, Known.wear]
    rw [List.filter_map]
    exact congrArg not (current_wear d _ _)

theorem recalls_wear (s : State) (name : String) : recalls a (s.wear d) name = recalls a s name := by
  unfold recalls State.wear
  dsimp only
  simp only [lapsed_wear, List.any_map, Function.comp_def, Deed.wear, Known.wear]

/-- Whatever does not look at the values in a turn is the same for both. -/
theorem talk_wear (s : State) (p : Turn → Bool) (blind : ∀ t : Turn, p (t.wear d) = p t) :
    (s.wear d).talk.any p = s.talk.any p := by
  unfold State.wear; dsimp only; rw [List.any_map]; exact any_same fun t _ => blind t

theorem told_wear (s : State) (x : Aside) : (x.wear d).told (s.wear d) = x.told s := by
  unfold Aside.told Aside.telling Aside.wear
  dsimp only
  cases x.turn with
  | none => rfl
  | some id => simp only [Option.map_some]; rw [talk_wear d s _ fun _ => rfl]

theorem todoLine_wear (s : State) (f : Fact) : todoLine a f (s.wear d) = todoLine a f s := by
  unfold todoLine
  rw [refusedLine_wear, wornLine_wear, talk_wear d s _ fun _ => rfl]
  have : ((s.wear d).question.map fun q => q.fact == f.name)
      = s.question.map fun q => q.fact == f.name := by
    unfold State.wear; dsimp only; rw [Option.map_map]; rfl
  rw [this]

theorem running_wear (s : State) (f : Fact) : running f (s.wear d) = running f s := by
  unfold running State.wear
  dsimp only
  rw [List.any_map]
  refine any_same fun r _ => ?_
  dsimp only [Function.comp, Run.wear]
  rw [current_wear]

theorem stands_wear (x : Failure) (w : Work) (known : List Known) :
    (x.wear d).stands a w (known.map (Known.wear d)) = x.stands a w known := by
  unfold Failure.stands Failure.wear
  dsimp only
  split
  · rw [lasting_wear, current_wear]
  · rw [current_wear]

theorem blocked_wear (s : State) (f : Fact) (w : Work) :
    blocked a f w (s.wear d) = blocked a f w s := by
  have failed : ((s.wear d).failures.filter fun x => x.fact == f.name)
      = (s.failures.filter fun x => x.fact == f.name).map (Failure.wear d) := by
    unfold State.wear; dsimp only; rw [List.filter_map]; rfl
  have tried : attempts f w false (s.wear d) = attempts f w false s := by
    unfold attempts
    dsimp only
    rw [failed, List.length_map, List.filter_map, List.length_map]
    have : ((s.wear d).runs.filter fun r => r.fact == f.name && !r.late)
        = (s.runs.filter fun r => r.fact == f.name && !r.late).map (Run.wear d) := by
      unfold State.wear; dsimp only; rw [List.filter_map]; rfl
    rw [this, List.length_map]
    rfl
  unfold blocked
  dsimp only
  rw [tried, failed]
  generalize (s.failures.filter fun x => x.fact == f.name) = l
  rw [List.any_map, List.length_map, List.getLast?_map, Option.map_map, List.find?_map]
  have : ((fun x : Failure => x.stands a w (s.wear d).known) ∘ Failure.wear d)
      = fun x => x.stands a w s.known := funext fun x => stands_wear d x w s.known
  rw [this]
  cases l.find? fun x => x.stands a w s.known <;> rfl

theorem settledWork_wear (s : State) (f : Fact) :
    settledWork a f (s.wear d) = settledWork a f s := by
  unfold settledWork
  simp only [running_wear, blocked_wear]

theorem finalStep_wear (s : State) (f : Fact) : finalStep a f (s.wear d) = finalStep a f s := by
  unfold finalStep
  simp only [todoLine_wear]

theorem isSecret_of {fact : String} {f : Fact} (find : a.find fact = some f) :
    a.isSecret fact = f.secret := by simp [Agent.isSecret, find]

theorem unfit_wear {k : Known} {fact : String} {g : Fact} (name : k.fact = fact)
    (find : a.find fact = some g) : g.unfit (k.wear d).value = g.unfit k.value := by
  unfold Fact.unfit Known.wear
  cases secret : g.secret with
  | true => simp
  | false =>
    dsimp only
    rw [name, d.plain fact k.value (by rw [isSecret_of find, secret])]

/-- Putting the ways in another order adds none. -/
theorem mem_sorted {f : Fact} {s : State} {group : List Way} {way : Way}
    (h : way ∈ sorted a f s group) : way ∈ group := by
  unfold sorted at h
  split at h
  · exact h
  split at h
  · exact h
  · rcases List.mem_append.mp h with h | h <;> exact (List.mem_filter.mp h).1

theorem todo_wear (s : State) : ∀ (fuel : Nat) (name : String),
    todo a (s.wear d) fuel name = todo a s fuel name := by
  intro fuel
  induction fuel with
  | zero => intro name; rfl
  | succ fuel ih =>
    intro name
    unfold todo
    cases find : a.find name with
    | none => rfl
    | some f =>
      have mem := (Agent.find_mem find).1
      dsimp only
      rw [factHolds_wear d s mem, settledWork_wear, finalStep_wear]
      have go : ∀ x y : List Todo, x = y →
          (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!x.isEmpty) = true then x else finalStep a f s)
          = (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!y.isEmpty) = true then y else finalStep a f s) := by
        rintro x _ rfl; rfl
      refine go _ _ ?_
      rw [List.flatMap_def, List.flatMap_def]
      congr 1
      refine List.map_congr_left fun group hg => ?_
      have holds : ∀ way ∈ group, ∀ n ∈ way, n.holds (s.wear d).known = n.holds s.known :=
        fun way hw n hn => holds_wear d s.known ⟨f, mem, group, hg, way, hw, hn⟩
      rw [any_same fun way hw => all_same fun n hn => holds way hw n hn]
      split
      · rfl
      · congr 1
        rw [show sorted a f (s.wear d) group = sorted a f s group from rfl]
        refine List.map_congr_left fun way hw => ?_
        rw [List.flatMap_def, List.flatMap_def]
        congr 1
        refine List.map_congr_left fun n hn => ?_
        rw [holds way (mem_sorted hw) n hn]
        split
        · rfl
        · rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, look_wear, ih]
          cases looked : look s.known n.fact with
          | none => rfl
          | some k =>
            cases find : a.find n.fact with
            | none => rfl
            | some g => simp only [Option.map_some, unfit_wear d (look_name looked) find]

theorem plan_wear (s : State) (name : String) : plan a (s.wear d) name = plan a s name := by
  unfold plan; rw [todo_wear]

theorem missing_wear (s : State) : missing a (s.wear d) = missing a s := by
  unfold missing focus
  simp only [plan_wear]
  rfl

theorem knownLines_wear (s : State) : knownLines a (s.wear d) = knownLines a s := by
  unfold knownLines
  rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, ← List.map_reverse,
    List.filterMap_map]
  refine filterMap_same fun k _ => ?_
  dsimp only [Function.comp]
  rw [show (k.wear d).fact = k.fact from rfl, look_wear]
  cases find : a.find k.fact with
  | none => rfl
  | some f =>
    dsimp only
    split
    · cases looked : look s.known k.fact with
      | none => rfl
      | some x =>
        simp only [Option.map_some]
        congr 1
        unfold Known.brief Known.wear
        cases secret : f.secret with
        | true => rfl
        | false =>
          dsimp only
          rw [look_name looked, d.plain k.fact x.value (by rw [isSecret_of find, secret])]
    · rfl

theorem deeds_wear (s : State) : (s.wear d).deeds.map (deedLine a) = s.deeds.map (deedLine a) := by
  unfold State.wear
  dsimp only
  rw [List.map_map]
  refine List.map_congr_left fun x _ => ?_
  dsimp only [Function.comp]
  unfold deedLine Deed.wear
  cases secret : a.isSecret x.fact with
  | true => simp
  | false => simp [d.plain x.fact x.value secret]

/-- **Secrets stay secret.** What the model is shown is the same whatever the secret values are, in
everything that the engine remembers. All that can be told from it is which limits they meet, and
whether they are the same as before. -/
theorem secrets_kept (s : State) : brief a (s.wear d) = brief a s := by
  have situations : situation a (s.wear d) = situation a s := by
    have opened : openLines a (s.wear d) = openLines a s := by
      refine filterMap_same fun f mem => ?_
      rw [show (s.wear d).known = s.known.map (Known.wear d) from rfl, ready_wear d _ mem]
    have wants : wantLines a (s.wear d) = wantLines a s := by
      unfold wantLines Todo.describe; simp only [plan_wear, recalls_wear]; rfl
    have shelved : shelvedLines a (s.wear d) = shelvedLines a s := by
      unfold shelvedLines; simp only [refusedLine_wear, wornLine_wear]
    have closing : closingLines a (s.wear d) = closingLines a s := by
      unfold closingLines focus
      have same : (s.wear d).question.isNone = s.question.isNone := by
        rw [show (s.wear d).question = s.question.map (Question.wear d) from rfl, Option.isNone_map]
      simp only [missing_wear, plan_wear, same]; rfl
    have question : questionLines a (s.wear d) = questionLines a s := by
      unfold questionLines
      rw [show (s.wear d).question = s.question.map (Question.wear d) from rfl]
      cases s.question with
      | none => rfl
      | some q =>
        simp only [Option.map_some]
        have : (q.wear d).replied (s.wear d) = q.replied s := talk_wear d s _ fun _ => rfl
        rw [this]
        simp only [wornLine_wear]
        rfl
    have recheck : recheckLines (s.wear d) = recheckLines s := by
      unfold recheckLines State.wear
      dsimp only
      rw [List.isEmpty_map, List.map_map]
      rfl
    have turns : turnLines (s.wear d) = turnLines s := by
      unfold turnLines State.wear
      dsimp only
      rw [List.getLast?_map, ← List.map_reverse, List.takeWhile_map, List.any_map]
      cases s.talk.getLast? <;> rfl
    have asides : (((s.wear d).asides.filter fun x => !x.told (s.wear d)).map fun x => x.text)
        = (s.asides.filter fun x => !x.told s).map fun x => x.text := by
      have : ((fun x : Aside => !x.told (s.wear d)) ∘ Aside.wear d) = fun x => !x.told s := by
        funext x; dsimp only [Function.comp]; rw [told_wear]
      rw [show (s.wear d).asides = s.asides.map (Aside.wear d) from rfl, List.filter_map, this,
        List.map_map]
      rfl
    unfold situation
    rw [knownLines_wear, opened, deeds_wear, wants, shelved, closing, question, recheck, turns, asides]
    rfl
  unfold brief
  rw [situations]
  congr 1
  rw [show (s.wear d).talk = s.talk.map (Turn.wear d) from rfl, List.map_map]
  rfl

/-- **What-ifs keep them too.** The result of one is the same whatever the secret values are that it
was looked up with. (A secret fact cannot itself be tried out.) -/
theorem asides_kept (r : Run) (result : String) :
    asideLine a (r.wear d) result = asideLine a r result := by
  have same : ((r.wear d).inputs.filter fun i => !a.isSecret i.fact)
      = r.inputs.filter fun i => !a.isSecret i.fact := by
    unfold Run.wear
    dsimp only
    rw [List.filter_map]
    refine (List.map_congr_left fun i hi => ?_).trans (List.map_id _)
    have plain := (List.mem_filter.mp hi).2
    dsimp only [Function.comp, Input.wear] at plain
    simp only [Bool.not_eq_eq_eq_not, Bool.not_true] at plain
    unfold Input.wear
    rw [d.plain i.fact i.value plain]
    rfl
  unfold asideLine
  rw [same]
  rfl

/-- A line that names no secret is the same whatever they are. -/
theorem fill_kept {line : Line} (plain : ∀ p ∈ line, ∀ facts, p = .value facts →
    ∀ fact ∈ facts, a.isSecret fact = false) (inputs : List Input) :
    fill line (inputs.map (Input.wear d)) = fill line inputs := by
  have piece : ∀ p ∈ line, p.fill (inputs.map (Input.wear d)) = p.fill inputs := by
    intro p hp
    cases p with
    | words text => rfl
    | value facts =>
      have same : facts.filterMap (fun fact =>
            ((inputs.map (Input.wear d)).find? fun i => i.fact == fact).map fun i => i.value.text)
          = facts.filterMap fun fact =>
            (inputs.find? fun i => i.fact == fact).map fun i => i.value.text := by
        refine filterMap_same fun fact hf => ?_
        rw [List.find?_map]
        have : ((fun i : Input => i.fact == fact) ∘ Input.wear d) = fun i => i.fact == fact := rfl
        rw [this]
        cases found : inputs.find? fun i => i.fact == fact with
        | none => rfl
        | some i =>
          have name : i.fact = fact := by simpa using List.find?_some found
          simp only [Option.map_some, Input.wear, name, d.plain fact i.value (plain _ hp facts rfl fact hf)]
      unfold Piece.fill
      dsimp only
      rw [same]
  unfold fill
  generalize "" = sofar
  induction line generalizing sofar with
  | nil => rfl
  | cons p rest ih =>
    simp only [List.foldl_cons]
    rw [piece p (by simp)]
    exact ih (fun q hq => plain q (by simp [hq])) (fun q hq => piece q (by simp [hq])) _

theorem gist_mem {line : Line} : ∀ p ∈ gist line, p ∈ line := by
  have go : ∀ (rest : Line) (split : Split), (∀ p ∈ split.seen, p ∈ line) → (∀ p ∈ split.kept, p ∈ line) →
      (∀ p ∈ rest, p ∈ line) → ∀ p ∈ (rest.foldl (fun (s : Split) piece =>
        let seen := s.seen ++ [piece]
        match piece with
        | .words _ => { s with seen := seen }
        | .value _ => { seen := seen, kept := seen }) split).kept, p ∈ line := by
    intro rest
    induction rest with
    | nil => exact fun _ _ kept _ => kept
    | cons x rest ih =>
      intro split seen kept all
      have more : ∀ p ∈ split.seen ++ [x], p ∈ line := by
        intro p hp
        rcases List.mem_append.mp hp with hp | hp
        · exact seen p hp
        · rw [List.mem_singleton.mp hp]; exact all x (by simp)
      rw [List.foldl_cons]
      refine ih _ ?_ ?_ fun p hp => all p (by simp [hp])
      · cases x <;> exact more
      · cases x
        · exact kept
        · exact more
  unfold gist
  dsimp only
  split
  · exact fun _ h => h
  · exact go line {} (by simp) (by simp) fun _ h => h

/-- **So do the lines that the engine says.** In an agent that passed the check every line comes out
the same, and so does its part that has to get through, whatever the secret values are. -/
theorem lines_kept (ok : Checked a) {f : Fact} (mem : f ∈ a.facts) {line : Line} (its : line ∈ f.lines)
    (inputs : List Input) :
    fill line (inputs.map (Input.wear d)) = fill line inputs
      ∧ fill (gist line) (inputs.map (Input.wear d)) = fill (gist line) inputs := by
  unfold Checked Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have shape := ok.1.2 f mem
  have plain : ∃ what more, lineProblems a f what line more = [] := by
    unfold howProblems workProblems at shape
    unfold Fact.lines at its
    split at its <;> rename_i how
    · simp only [how, List.append_eq_nil_iff] at shape
      rcases List.mem_cons.mp its with rfl | its
      · exact ⟨_, _, shape.1.1.1.1.1.1⟩
      · rw [List.mem_singleton.mp its]; exact ⟨_, _, shape.1.1.1.1.1.2⟩
    · simp only [how, List.append_eq_nil_iff] at shape
      rw [List.mem_singleton.mp its]; exact ⟨_, _, shape.1⟩
    · simp only [how, List.append_eq_nil_iff] at shape
      rw [List.mem_singleton.mp its]; exact ⟨_, _, shape.1.1⟩
    · cases its
  obtain ⟨what, more, plain⟩ := plain
  have plain : ∀ p ∈ line, ∀ facts, p = .value facts → ∀ fact ∈ facts, a.isSecret fact = false := by
    rintro p hp facts rfl fact hf
    have := List.flatMap_eq_nil_iff.mp plain _ hp
    simp only [List.append_eq_nil_iff] at this
    obtain ⟨sure, each⟩ := this
    have each := List.filterMap_eq_nil_iff.mp each fact hf
    unfold Agent.isSecret
    split at each
    · rename_i g find
      simp only [find, Option.map_some, Option.getD_some]
      simpa using each
    · split at sure
      · rename_i there; rw [ite_eq_left there] at each; cases each
      · cases sure
  exact ⟨fill_kept d plain inputs, fill_kept d (fun p hp => plain p (gist_mem p hp)) inputs⟩

/-! ## Texts that are still locked -/

/-- Takes away the text of `f`, if its needs are not met. -/
def Fact.lock (known : List Known) (f : Fact) : Fact :=
  match f.how with
  | .know _ => if !f.needs.isEmpty && !f.ready known then { f with how := .know "" } else f
  | _ => f

def Agent.lock (a : Agent) (known : List Known) : Agent :=
  { a with facts := a.facts.map (Fact.lock known) }

variable {known : List Known}

/-- Either nothing is taken away, or it is a text that is still locked. -/
theorem lock_cases (f : Fact) : f.lock known = f
    ∨ f.lock known = { f with how := .know "" } ∧ (∃ text, f.how = .know text)
      ∧ f.needs.isEmpty = false ∧ f.ready known = false := by
  unfold Fact.lock
  split
  · rename_i text how
    split
    · rename_i shut
      simp only [Bool.and_eq_true, Bool.not_eq_eq_eq_not, Bool.not_true] at shut
      exact .inr ⟨rfl, ⟨text, how⟩, shut⟩
    · exact .inl rfl
  · exact .inl rfl

/-- Whatever does not look at the text of a fact is the same for both. -/
theorem lock_same {β : Sort _} (g : Fact → β)
    (blind : ∀ f text, f.how = .know text → g { f with how := .know "" } = g f) (f : Fact) :
    g (f.lock known) = g f := by
  rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, _⟩
  · rw [same]
  · rw [same]; exact blind f text how

theorem lock_name (f : Fact) : (f.lock known).name = f.name := lock_same Fact.name (by simp) f
theorem lock_about (f : Fact) : (f.lock known).about = f.about := lock_same Fact.about (by simp) f
theorem lock_secret (f : Fact) : (f.lock known).secret = f.secret := lock_same Fact.secret (by simp) f
theorem lock_allNeeds (f : Fact) : (f.lock known).allNeeds = f.allNeeds :=
  lock_same Fact.allNeeds (by intro f _ how; simp [Fact.allNeeds, how]) f
theorem lock_confirms (f : Fact) : (f.lock known).confirms = f.confirms :=
  lock_same Fact.confirms (by intro f _ how; simp [Fact.confirms, how]) f
theorem lock_button (f : Fact) : (f.lock known).button = f.button :=
  lock_same Fact.button (by intro f _ how; simp [Fact.button, how]) f
theorem lock_acts (f : Fact) : (f.lock known).acts = f.acts :=
  lock_same Fact.acts (by intro f _ how; simp [Fact.acts, how]) f
theorem lock_listed (f : Fact) : (f.lock known).listed = f.listed :=
  lock_same Fact.listed (by intro f _ how; simp [Fact.listed, Fact.acts, how]) f

theorem find_lock (name : String) :
    (a.lock known).find name = (a.find name).map (Fact.lock known) := by
  unfold Agent.find Agent.lock
  rw [List.find?_map]
  congr
  funext f; simp [lock_name]

/-- Whatever is asked of a fact by name, without looking at its text, is the same for both. -/
theorem asked_lock {β : Type} (g : Fact → β) (same : ∀ f, g (f.lock known) = g f) (name : String) :
    ((a.lock known).find name).map g = (a.find name).map g := by
  rw [find_lock, Option.map_map, show g ∘ Fact.lock known = g from funext same]

theorem isConfirm_lock (name : String) : (a.lock known).isConfirm name = a.isConfirm name := by
  unfold Agent.isConfirm; rw [asked_lock _ lock_confirms]

theorem lock_open (f : Fact) : (f.lock known).open = f.open :=
  lock_same Fact.open (by intro f _ how; simp [Fact.open, how]) f

theorem isOpen_lock (name : String) : (a.lock known).isOpen name = a.isOpen name := by
  unfold Agent.isOpen; rw [asked_lock _ lock_open]

theorem isPick_lock (name : String) : (a.lock known).isPick name = a.isPick name := by
  unfold Agent.isPick
  rw [asked_lock _ fun f => lock_same Fact.isPick (by intro f _ how; simp [Fact.isPick, how]) f]

theorem wantsButton_lock (name : String) : (a.lock known).wantsButton name = a.wantsButton name := by
  unfold Agent.wantsButton; rw [asked_lock _ lock_button]

theorem isSecret_lock (name : String) : (a.lock known).isSecret name = a.isSecret name := by
  unfold Agent.isSecret; rw [asked_lock _ lock_secret]

theorem aboutOf_lock (name : String) : (a.lock known).aboutOf name = a.aboutOf name := by
  unfold Agent.aboutOf; rw [asked_lock _ fun f => by rw [lock_name, lock_about]]

theorem holds_lock (s : State) (f : Fact) : (f.lock known).holds s = f.holds s :=
  lock_same (fun f => f.holds s) (by
    intro f _ how
    simp [Fact.holds, how, Fact.ready, Fact.allNeeds]) f

theorem unfit_lock (v : Value) (f : Fact) : (f.lock known).unfit v = f.unfit v :=
  lock_same (fun f => f.unfit v) (by intro f _ how; simp [Fact.unfit, Fact.open, how]) f

theorem lasting_lock (inputs : List Input) : lasting (a.lock known) inputs = lasting a inputs := by
  unfold lasting
  have drifts : ∀ f : Fact, (f.lock known).drifts = f.drifts :=
    lock_same Fact.drifts (by intro f _ how; simp [Fact.drifts, Fact.supplied, how])
  simp only [asked_lock _ drifts]

theorem refusedLine_lock (s : State) (f : Fact) :
    refusedLine (a.lock known) (f.lock known) s = refusedLine a f s := by
  unfold refusedLine; simp only [lasting_lock, lock_name]

theorem wornLine_lock (s : State) (f : Fact) :
    wornLine (a.lock known) (f.lock known) s = wornLine a f s := by
  unfold wornLine; simp only [lasting_lock, lock_name]

theorem finalStep_lock (s : State) (f : Fact) :
    finalStep (a.lock known) (f.lock known) s = finalStep a f s := by
  rw [lock_same (fun f => finalStep (a.lock known) f s)
    (by intro f _ how; simp [finalStep, how]) f]
  unfold finalStep todoLine refusedLine wornLine
  simp only [lasting_lock]

theorem settledWork_lock (s : State) (f : Fact) :
    settledWork (a.lock known) (f.lock known) s = settledWork a f s := by
  rw [lock_same (fun f => settledWork (a.lock known) f s)
    (by intro f _ how; simp [settledWork, how]) f]
  unfold settledWork blocked Failure.stands
  simp only [lasting_lock]

theorem leads_lock : ∀ (fuel : Nat) (name fact : String),
    (a.lock known).leads fuel name fact = a.leads fuel name fact := by
  intro fuel
  induction fuel with
  | zero => intro name fact; rfl
  | succ fuel ih =>
    intro name fact
    unfold Agent.leads
    rw [asked_lock _ fun f => by unfold Fact.needed; rw [lock_allNeeds]]
    simp only [ih]

theorem requires_lock : ∀ (fuel : Nat) (name fact : String),
    (a.lock known).requires fuel name fact = a.requires fuel name fact := by
  intro fuel
  induction fuel with
  | zero => intro name fact; rfl
  | succ fuel ih =>
    intro name fact
    unfold Agent.requires
    rw [asked_lock _ fun f => by rw [lock_allNeeds]]
    simp only [ih]

theorem depth_lock : (a.lock known).depth = a.depth := by simp [Agent.depth, Agent.lock]

theorem covers_lock (fact : String) (way : Way) : (a.lock known).covers fact way = a.covers fact way := by
  unfold Agent.covers; simp only [depth_lock, leads_lock]

theorem recalls_lock (s : State) (name : String) : recalls (a.lock known) s name = recalls a s name := by
  unfold recalls
  rw [asked_lock _ fun f => lock_same (fun f => f.lasts.isNone && !f.lapsed s.known)
    (by intro f _ how; simp [Fact.lapsed, Fact.picksFrom, how]) f]
  simp only [depth_lock, leads_lock]

theorem sorted_lock (s : State) (f : Fact) (group : List Way) :
    sorted (a.lock known) (f.lock known) s group = sorted a f s group := by
  unfold sorted Fact.telling
  simp only [lock_allNeeds, covers_lock, isConfirm_lock, funext (covers_lock (a := a) (known := known) _)]

theorem todo_lock (s : State) : ∀ (fuel : Nat) (name : String),
    todo (a.lock known) s fuel name = todo a s fuel name := by
  intro fuel
  induction fuel with
  | zero => intro name; rfl
  | succ fuel ih =>
    intro name
    unfold todo
    rw [find_lock]
    cases a.find name with
    | none => rfl
    | some f =>
      simp only [Option.map_some, holds_lock, settledWork_lock, finalStep_lock, lock_allNeeds,
        find_lock, sorted_lock, ih]
      have go : ∀ x y : List Todo, x = y →
          (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!x.isEmpty) = true then x else finalStep a f s)
          = (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!y.isEmpty) = true then y else finalStep a f s) := by
        rintro x _ rfl; rfl
      refine go _ _ ?_
      congr 1; funext group
      split
      · rfl
      · congr 1
        refine List.map_congr_left fun way _ => ?_
        rw [List.flatMap_def, List.flatMap_def]
        congr 1
        refine List.map_congr_left fun n _ => ?_
        split
        · rfl
        · cases look s.known n.fact with
          | none => rfl
          | some k =>
            cases a.find n.fact with
            | none => rfl
            | some g => simp only [Option.map_some, unfit_lock]

theorem plan_lock (s : State) (name : String) : plan (a.lock known) s name = plan a s name := by
  unfold plan
  rw [depth_lock, todo_lock]

theorem missing_lock (s : State) : missing (a.lock known) s = missing a s := by
  unfold missing focus
  simp only [plan_lock]

theorem facts_lock {β : Type} (g : Fact → Option β) (same : ∀ f, g (f.lock known) = g f) :
    (a.lock known).facts.filterMap g = a.facts.filterMap g := by
  unfold Agent.lock
  rw [List.filterMap_map, show g ∘ Fact.lock known = g from funext same]

theorem takes_lock (name : String) : (a.lock known).takes name = a.takes name := by
  unfold Agent.takes
  simp only [depth_lock, leads_lock]
  exact facts_lock _ fun f => by rw [lock_name, lock_open]

theorem system_lock : (a.lock known).system = a.system := by
  have common : (a.lock known).common = a.common := by
    refine facts_lock _ fun f => ?_
    rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, needs, _⟩
    · rw [same]
    · rw [same]; simp [how, needs]
  have menu : (a.lock known).menu = a.menu := by
    unfold Agent.menu
    refine congrArg (fun g => a.can.filterMap g) (funext fun name => ?_)
    simp only [takes_lock, requires_lock, depth_lock]
    exact asked_lock (fun f => _ ++ f.about ++ _) (fun f => by rw [lock_about]) name
  have notable : (a.lock known).notable = a.notable :=
    facts_lock _ fun f => by
      rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, _⟩
      · rw [same]
      · rw [same]; simp [how]
  have lookups : (a.lock known).lookups = a.lookups :=
    facts_lock _ fun f => by
      rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, _⟩
      · rw [same]
      · rw [same]; simp [how]
  have infers : (a.lock known).facts.any Fact.infers = a.facts.any Fact.infers := by
    unfold Agent.lock
    rw [List.any_map, show Fact.infers ∘ Fact.lock known = Fact.infers from
      funext fun f => lock_same Fact.infers (by intro f _ how; simp [Fact.infers, how]) f]
  have noting : (a.lock known).noting = a.noting := by
    unfold Agent.noting; rw [notable, lookups, infers]; rfl
  have confirms : (a.lock known).facts.any Fact.confirms = a.facts.any Fact.confirms := by
    unfold Agent.lock
    rw [List.any_map, show Fact.confirms ∘ Fact.lock known = Fact.confirms from funext lock_confirms]
  have writing : (a.lock known).writing = a.writing := by
    unfold Agent.writing; rw [notable, confirms]; rfl
  unfold Agent.system
  rw [common, menu, notable, lookups, noting, writing]
  rfl

/-- **What is locked stays locked.** What the model is shown is the same whatever is written in the
reference texts whose needs are not met. -/
theorem locks_hold (s : State) : brief (a.lock s.known) s = brief a s := by
  have situations : situation (a.lock s.known) s = situation a s := by
    have known_ : knownLines (a.lock s.known) s = knownLines a s := by
      unfold knownLines
      congr; funext k
      rw [find_lock]
      cases a.find k.fact with
      | none => rfl
      | some f =>
        simp only [Option.map_some, lock_listed]
        congr 2
        funext k
        unfold Known.brief
        rw [lock_secret, lock_name]
    have open_ : openLines (a.lock s.known) s = openLines a s := by
      refine facts_lock _ fun f => ?_
      rcases lock_cases (known := s.known) f with same | ⟨same, ⟨text, how⟩, needs, shut⟩
      · rw [same]
      · have : Fact.ready { f with how := .know "" } s.known = false := by
          rw [← shut]; simp [Fact.ready, Fact.allNeeds, how]
        rw [same]; simp [how, this, shut]
    have deeds : deedLine (a.lock s.known) = deedLine a := by
      funext d; unfold deedLine; rw [isSecret_lock, aboutOf_lock]
    have wants : wantLines (a.lock s.known) s = wantLines a s := by
      unfold wantLines Todo.describe
      simp only [plan_lock, aboutOf_lock, isConfirm_lock, isOpen_lock, isPick_lock, recalls_lock]
    have shelved : shelvedLines (a.lock s.known) s = shelvedLines a s := by
      unfold shelvedLines
      rw [show (a.lock s.known).facts = a.facts.map (Fact.lock s.known) from rfl, List.filterMap_map]
      congr 1; funext f
      simp only [Function.comp, lock_confirms, lock_about, refusedLine_lock, wornLine_lock]
    have closing : closingLines (a.lock s.known) s = closingLines a s := by
      unfold closingLines focus
      rw [missing_lock]
      have : ∀ w : Option String,
          ((w.bind fun w => (a.lock s.known).find w).map fun f => f.needed)
            = (w.bind fun w => a.find w).map fun f => f.needed := by
        intro w
        cases w with
        | none => rfl
        | some w => exact asked_lock _ (fun f => by unfold Fact.needed; rw [lock_allNeeds]) w
      simp only [plan_lock, this, funext isConfirm_lock]
    have question : questionLines (a.lock s.known) s = questionLines a s := by
      unfold questionLines
      have worn : ∀ q : Question,
          ((a.lock s.known).find q.fact).map (fun f => wornLine (a.lock s.known) f s)
            = (a.find q.fact).map fun f => wornLine a f s := by
        intro q
        rw [find_lock, Option.map_map]
        exact congrArg (fun g => (a.find q.fact).map g) (funext fun f => wornLine_lock s f)
      simp only [wantsButton_lock, worn]
    unfold situation
    rw [known_, open_, deeds, wants, shelved, closing, question]
  unfold brief
  rw [situations, system_lock]

end

end Penny
