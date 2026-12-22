import Penny.Check
import Penny.Proofs.Events

/-!
# What the log has to show

What counts as evidence for a value or for a yes, and that the notebook never says more than the log
can show. `Guarantees.lean` states what follows from it.
-/

namespace Penny

open scoped List

/-- The agent has passed the check. The SDK refuses to build one that has not. -/
def Checked (a : Agent) : Prop := a.problems = []

/-- `words` are the line of `fact` with these values filled in, and `heard` reports that they got
through when we said them in turn `turn`: all of them, or at least as far as the last value. `text`
is what the person heard. -/
def Asked (a : Agent) (fact : String) (inputs : List Input) (turn : Nat) (words text : String)
    (heard : Event) : Prop :=
  ∃ f line button, a.find fact = some f ∧ f.how = .confirm line button ∧ words = fill line inputs
    ∧ ((heard = .heard turn ∧ text = words)
      ∨ (heard = .cut turn text ∧ Text.has text (fill (gist line) inputs) = true))

/-- We asked for exactly this, they heard it, and then they pressed the button of that question. -/
def Pressed (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  ∃ turn words text heard, Asked a fact inputs turn words text heard
    ∧ [.did (.say turn words), .took heard, .took (.pressed true turn)] <+ log

/-- The person said `part`, after we had begun to say `words` in turn `turn`. -/
def Replied (log : List Entry) (turn : Nat) (words part : String) : Prop :=
  ∃ plain seen, plain.isEmpty = false
    ∧ [.did (.say turn words), .took (.said part plain seen)] <+ log

/-- What a model was given to read, and all of it: the question as they heard it, and a reply. -/
def asRead (id : Nat) (prompt : Prompt) (text : String) (parts : List String) : Entry :=
  .did (.think id prompt (some { question := text, reply := " ".intercalate parts }))

/-- We asked for exactly this, they heard it, and a model read what they said as a yes. It was shown
nothing but the question as they heard it and their reply, and that is made of what they really said
after we had begun to ask. A question that wants a button is never read this way. -/
def ReadAsYes (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  a.wantsButton fact = false ∧ ∃ turn words text heard id prompt parts,
    Asked a fact inputs turn words text heard
      ∧ [.did (.say turn words), .took heard, asRead id prompt text parts, .took (.read id .yes)] <+ log
      ∧ parts ≠ [] ∧ ∀ part ∈ parts, Replied log turn words part

/-- They said yes to exactly this. -/
def Agreed (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  Pressed a log fact inputs ∨ ReadAsYes a log fact inputs

/-- A model handed in this note, and it says just this. -/
def Noted (a : Agent) (log : List Entry) (fact : String) (value : Value) (n : Note) : Prop :=
  ∃ call notes, .took (.noted call notes) ∈ log ∧ n ∈ notes.all ∧ Means a fact value n

/-- A model noted this value for `fact`, together with words that are found in what the person had
said by then. That the words mean this value is up to the model. -/
def Quoted (a : Agent) (log : List Entry) (fact : String) (value : Value) : Prop :=
  ∃ n parts, Noted a log fact value n ∧ n.quote.isEmpty = false
    ∧ Text.has (" " ++ " ".intercalate parts ++ " ") (" " ++ n.quote ++ " ") = true
    ∧ ∀ part ∈ parts, ∃ text seen, .took (.said text part seen) ∈ log

/-- Where a verified value comes from. Never from a model. -/
inductive Vouched (a : Agent) (log : List Entry) (fact : String) (value : Value) : Prop
  /-- The application supplied it. -/
  | given (told : .took (.told fact (some value)) ∈ log)
  /-- Application code was started for it, and answered with this value. -/
  | found (id : Nat) (inputs : List Input)
      (ran : [.did (.run id fact inputs), .took (.ran id (.ok value))] <+ log)
  /-- We said its line, and they heard all of it. -/
  | told (f : Fact) (line : Line) (id : Nat) (inputs : List Input) (find : a.find fact = some f)
      (how : f.how = .say line)
      (heard : [.did (.say id (fill line inputs)), .took (.heard id)] <+ log)
  /-- They pressed the button for it. A yes that a model read is not enough. -/
  | pressed (inputs : List Input) (yes : Pressed a log fact inputs)

/-- Where a value comes from, and what it was made from. -/
inductive Source (a : Agent) (log : List Entry) (fact : String) (value : Value) (inputs : List Input) :
    Prop
  /-- The application supplied it. -/
  | given (f : Fact) (find : a.find fact = some f) (how : f.how = .given)
      (told : .took (.told fact (some value)) ∈ log)
  /-- It was looked up with just these values. -/
  | found (id : Nat) (ran : [.did (.run id fact inputs), .took (.ran id (.ok value))] <+ log)
  /-- It was done. -/
  | done (act : a.isAct fact = true)
  /-- A model noted it, when it had all that it needs. -/
  | noted (f : Fact) (find : a.find fact = some f) (met : f.metBy inputs = true) (n : Note)
      (noted : Noted a log fact value n)
  /-- We said its line with just these values in it, and they heard all of it. -/
  | told (line : Line) (id : Nat)
      (heard : [.did (.say id (fill line inputs)), .took (.heard id)] <+ log)
  /-- They said yes to a question with just these values in it. -/
  | agreed (yes : Agreed a log fact inputs)

/-- Only the application can say what `fact` is. -/
def Agent.Supplies (a : Agent) (fact : String) : Prop := ∃ f, a.find fact = some f ∧ f.how = .given

/-- What the application last said about `fact`, if it has not taken it back. -/
def lastTold (fact : String) (log : List Entry) : Option Value :=
  log.foldl (fun sofar x =>
    match x with
    | .took (.told name value) => if name == fact then value else sofar
    | _ => sofar) none

/-- **As far as the log can tell, this value still counts.** If the application supplies it, then it
is the last that the application said about it. If not, then everything that it was made from still
has the same value, and that counts as well, all the way down. Only what was done stays done. -/
inductive Current (a : Agent) (log : List Entry) : String → Value → Prop
  | intro {fact : String} {value : Value} (inputs : List Input)
      (source : Source a log fact value inputs)
      (last : a.Supplies fact → lastTold fact log = some value) (now : Input → Value)
      (same : a.isAct fact = false → ∀ i ∈ inputs, (now i).data = i.value.data)
      (still : a.isAct fact = false → ∀ i ∈ inputs, Current a log i.fact (now i)) :
      Current a log fact value

/-- An entry of the notebook has the evidence it needs. -/
structure Backed (a : Agent) (log : List Entry) (k : Known) : Prop where
  sure : k.trust = .verified → Vouched a log k.fact k.value
  yes : a.isConfirm k.fact = true → k.firm = false ∧ Agreed a log k.fact k.inputs
  said : k.trust = .heard → a.isConfirm k.fact = true ∨ Quoted a log k.fact k.value
  pick : ∀ f list, a.find k.fact = some f → f.how = .pick list →
    ∃ v, Vouched a log list v ∧ ∃ item ∈ v.items, k.value = item.value
  closed : ∀ f, a.find k.fact = some f → f.open = false → f.confirms = false → k.trust = .verified
  source : Source a log k.fact k.value k.inputs
  firm : k.firm = true → a.isAct k.fact = true

/-! ## More log is more evidence -/

section
variable {a : Agent} {log more : List Entry}

theorem Pressed.mono {fact : String} {inputs : List Input} (h : Pressed a log fact inputs)
    (sub : log <+ more) : Pressed a more fact inputs := by
  obtain ⟨turn, words, text, heard, put, h⟩ := h
  exact ⟨turn, words, text, heard, put, h.trans sub⟩

theorem Replied.mono {turn : Nat} {words part : String} (h : Replied log turn words part)
    (sub : log <+ more) : Replied more turn words part := by
  obtain ⟨plain, seen, real, h⟩ := h
  exact ⟨plain, seen, real, h.trans sub⟩

theorem Agreed.mono {fact : String} {inputs : List Input} (h : Agreed a log fact inputs)
    (sub : log <+ more) : Agreed a more fact inputs := by
  rcases h with h | ⟨spoken, turn, words, text, heard, id, prompt, parts, put, h, some_, said⟩
  · exact .inl (h.mono sub)
  · exact .inr ⟨spoken, turn, words, text, heard, id, prompt, parts, put, h.trans sub, some_,
      fun part hp => (said part hp).mono sub⟩

theorem Noted.mono {fact : String} {value : Value} {n : Note} (h : Noted a log fact value n)
    (sub : log <+ more) : Noted a more fact value n := by
  obtain ⟨call, notes, noted, mem, means⟩ := h
  exact ⟨call, notes, sub.subset noted, mem, means⟩

theorem Quoted.mono {fact : String} {value : Value} (h : Quoted a log fact value)
    (sub : log <+ more) : Quoted a more fact value := by
  obtain ⟨n, parts, noted, some_, has, said⟩ := h
  refine ⟨n, parts, noted.mono sub, some_, has, fun part hp => ?_⟩
  obtain ⟨text, seen, said⟩ := said part hp
  exact ⟨text, seen, sub.subset said⟩

theorem Source.mono {fact : String} {value : Value} {inputs : List Input}
    (h : Source a log fact value inputs) (sub : log <+ more) : Source a more fact value inputs := by
  cases h with
  | given f find how h => exact .given f find how (sub.subset h)
  | found id h => exact .found id (h.trans sub)
  | done act => exact .done act
  | noted f find met n h => exact .noted f find met n (h.mono sub)
  | told line id h => exact .told line id (h.trans sub)
  | agreed yes => exact .agreed (yes.mono sub)

theorem Vouched.mono {fact : String} {value : Value} (h : Vouched a log fact value)
    (sub : log <+ more) : Vouched a more fact value := by
  cases h with
  | given h => exact .given (sub.subset h)
  | found id inputs h => exact .found id inputs (h.trans sub)
  | told f line id inputs find how h => exact .told f line id inputs find how (h.trans sub)
  | pressed inputs h => exact .pressed inputs (h.mono sub)

theorem Backed.mono {k : Known} (h : Backed a log k) (sub : log <+ more) : Backed a more k where
  sure v := (h.sure v).mono sub
  yes c := ⟨(h.yes c).1, (h.yes c).2.mono sub⟩
  said t := (h.said t).imp id fun q => q.mono sub
  pick f list find how := by
    obtain ⟨v, backed, item⟩ := h.pick f list find how
    exact ⟨v, backed.mono sub, item⟩
  closed := h.closed
  source := h.source.mono sub
  firm := h.firm

/-- If the last entry of `l` is not the last one of the log, all of `l` is in the rest. -/
theorem sublist_before {l : List Entry} {x y : Entry} (other : y ≠ x) (h : l ++ [y] <+ log ++ [x]) :
    l ++ [y] <+ log := by
  obtain ⟨l₁, l₂, eq, h₁, h₂⟩ := List.sublist_append_iff.mp h
  rcases List.eq_nil_or_concat l₂ with rfl | ⟨front, last, rfl⟩
  · simpa [eq] using h₁
  · rw [List.concat_eq_append, ← List.append_assoc] at eq
    obtain ⟨_, same⟩ := List.append_inj' eq rfl
    have same := List.singleton_inj.mp same
    subst same
    have := h₂.subset (a := y) (by simp)
    simp [other] at this

end

/-- Whatever the engine finds in the notebook still counts, if the notebook is right about each entry
and has the application's last word. -/
theorem look_current {a : Agent} {log : List Entry} {known : List Known}
    (source : ∀ k ∈ known, Source a log k.fact k.value k.inputs)
    (firm : ∀ k ∈ known, k.firm = true → a.isAct k.fact = true)
    (last : ∀ k ∈ known, a.Supplies k.fact → lastTold k.fact log = some k.value)
    {fact : String} {k : Known} (h : look known fact = some k) : Current a log k.fact k.value := by
  have go : ∀ (fuel : Nat) (fact : String) (k : Known), alive fuel known fact = some k →
      Current a log k.fact k.value := by
    intro fuel
    induction fuel with
    | zero => intro _ _ h; simp [alive] at h
    | succ fuel ih =>
      intro fact k h
      unfold alive at h
      split at h
      · cases h
      rename_i x found
      split at h
      · rename_i all
        cases h
        simp only [Bool.and_eq_true, Bool.not_eq_true'] at all
        have mem := List.mem_of_find?_eq_some found
        have below : a.isAct k.fact = false → ∀ i ∈ k.inputs, ∃ x, alive fuel known i.fact = some x
            ∧ x.value.data = i.value.data := by
          intro look_ i hi
          have := List.all_eq_true.mp all.2 i hi
          split at this
          · rename_i x here
            exact ⟨x, here, by simpa using this⟩
          · rw [firm k mem this] at look_; cases look_
        refine .intro k.inputs (source k mem) (last k mem)
          (fun i => ((alive fuel known i.fact).getD k).value) (fun act i hi => ?_) fun act i hi => ?_
        · obtain ⟨x, here, same⟩ := below act i hi
          rw [here]; exact same
        · obtain ⟨x, here, _⟩ := below act i hi
          have name : x.fact = i.fact := by simpa using List.find?_some (alive_find here)
          rw [here, ← name]; exact ih _ _ here
      · cases h
  exact go _ _ _ h

/-! ## Agents that passed the check -/

section
variable {a : Agent}

theorem twice_unique : ∀ {facts : List Fact}, twice (facts.map fun f => f.name) = [] →
    ∀ f ∈ facts, facts.find? (fun g => g.name == f.name) = some f := by
  intro facts none f hf
  have few : ((facts.map fun f => f.name).filter fun m => m == f.name).length ≤ 1 := by
    have := List.filter_eq_nil_iff.mp none f.name (List.mem_map.mpr ⟨f, hf, rfl⟩)
    simpa using this
  rw [List.filter_map, List.length_map] at few
  have mem : f ∈ facts.filter fun g => g.name == f.name := List.mem_filter.mpr ⟨hf, by simp⟩
  have only : facts.filter (fun g => g.name == f.name) = [f] := by
    match h : facts.filter (fun g => g.name == f.name) with
    | [] => rw [h] at mem; cases mem
    | [g] => rw [h] at mem; rw [h, List.mem_singleton.mp mem]
    | g :: g' :: rest =>
      have : (facts.filter (fun g => g.name == f.name)).length ≤ 1 := few
      rw [h] at this
      simp at this
  rw [← List.head?_filter, only]
  rfl

theorem Checked.unique (ok : Checked a) {f : Fact} (h : f ∈ a.facts) : a.find f.name = some f := by
  unfold Checked Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.map_eq_nil_iff] at ok
  exact twice_unique ok.1.1.1.1.1 f h

/-- What is picked from exists, and is supplied by the application. -/
theorem Checked.supplied (ok : Checked a) {f : Fact} {list : String} (h : f ∈ a.facts)
    (how : f.how = .pick list) :
    ∃ g, a.find list = some g ∧ g.open = false ∧ g.confirms = false := by
  unfold Checked Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have needs := ok.1.1.2 f h
  have shape := ok.1.2 f h
  cases found : a.find list with
  | none =>
    unfold needProblems at needs
    have := List.flatMap_eq_nil_iff.mp needs [[{ fact := list }]] (by simp [Fact.allNeeds, how])
    simp [found] at this
  | some g =>
    refine ⟨g, rfl, ?_⟩
    unfold howProblems at shape
    simp only [how, found, List.append_eq_nil_iff] at shape
    have shape := shape.2
    unfold Fact.open Fact.confirms
    split at shape <;> simp_all

/-- Whatever a yes covers that came from the person or the model is named in the question. -/
theorem Checked.named (ok : Checked a) {f g : Fact} {line : Line} {button : Bool} (h : f ∈ a.facts)
    (how : f.how = .confirm line button) {fact : String} (needed : fact ∈ f.needed)
    (find : a.find fact = some g) (opens : g.open = true) (plain : g.secret = false) :
    fact ∈ Line.facts line := by
  unfold Checked Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have := ok.1.2 f h
  unfold howProblems at this
  simp only [how, List.append_eq_nil_iff] at this
  have := List.filterMap_eq_nil_iff.mp this.2 fact needed
  simpa [find, opens, plain] using this

end

/-! ## The notebook never says more than the log -/

/-- What was handed to application code when it was started. -/
structure Handed (a : Agent) (before : List Entry) (fact : String) (inputs : List Input) : Prop where
  /-- Every need is met by what was handed over. -/
  met : ∃ f, a.find fact = some f ∧ f.metBy inputs = true
  /-- Whatever passes for verified is. -/
  sure : ∀ i ∈ inputs, i.trust = .verified → Vouched a before i.fact i.value
  /-- Whatever passes for heard is a yes, or was noted with words that the person really used. -/
  said : ∀ i ∈ inputs, i.trust = .heard → a.isConfirm i.fact = true ∨ Quoted a before i.fact i.value
  /-- If there is a yes among it, then the yes was about all the rest, with the same values. -/
  yes : a.isAct fact = true → ∀ yes ∈ inputs, a.isConfirm yes.fact = true →
    ∃ covered, Agreed a before yes.fact covered
      ∧ ∀ i ∈ inputs, i.fact = yes.fact
        ∨ ∃ x ∈ covered, x.fact = i.fact ∧ x.value.data = i.value.data
  /-- What was picked is one of the choices that the application supplied. -/
  pick : ∀ i ∈ inputs, ∀ f list, a.find i.fact = some f → f.how = .pick list →
    ∃ v, Vouched a before list v ∧ ∃ item ∈ v.items, i.value = item.value
  /-- Every earlier start of the same act has been answered, and not with "it broke". -/
  clear : a.isAct fact = true → ∀ id inputs, .did (.run id fact inputs) ∈ before →
    ∃ o, o.unclear = false ∧ [.did (.run id fact inputs), .took (.ran id o)] <+ before

def Justified (a : Agent) (before : List Entry) : Entry → Prop
  | .did (.run _ fact inputs) => Handed a before fact inputs
  | _ => True

/-- Whatever may answer turn `turn` was really said, and after we had begun to say `words` in it. -/
def Answers (log : List Entry) (talk : List Turn) (turn : Nat) (words : String) : Prop :=
  ∀ u ∈ talk, u.answers turn = true → Replied log turn words u.text

/-- Words of `name` that are on their way are just its line, filled in. -/
def Spoken (a : Agent) (log : List Entry) (talk : List Turn) (t : Turn) (name : String) : Prop :=
  ∃ f line, a.find name = some f ∧ f.spoken = some line ∧ t.core = fill (gist line) t.inputs
    ∧ t.text = fill line t.inputs ∧ .did (.say t.id t.text) ∈ log ∧ Answers log talk t.id t.text

/-- A question that is open has been put and heard. -/
def Open (a : Agent) (log : List Entry) (talk : List Turn) (q : Question) : Prop :=
  ∃ words heard, Asked a q.fact q.inputs q.turn words q.text heard
    ∧ [.did (.say q.turn words), .took heard] <+ log ∧ Answers log talk q.turn words

/-- What is being read is the question and their reply. The last of it may still be a guess. -/
def BeingRead (a : Agent) (log : List Entry) (talk : List Turn) (t : Thought) (q : Question) : Prop :=
  a.wantsButton q.fact = false
    ∧ ∃ words heard prompt parts, Asked a q.fact q.inputs q.turn words q.text heard
      ∧ Answers log talk q.turn words
      ∧ [.did (.say q.turn words), .took heard, asRead t.id prompt q.text parts] <+ log
      ∧ (t.reading = some .yes → [.did (.say q.turn words), .took heard,
          asRead t.id prompt q.text parts, .took (.read t.id .yes)] <+ log)
      ∧ parts ≠ []
      ∧ ∀ part ∈ parts, Replied log q.turn words part ∨ (t.guess.isSome = true ∧ part = t.draft)

structure Holds (a : Agent) (log : List Entry) (s : State) : Prop where
  talk : ∀ t ∈ s.talk, t.hearing = .saying → ∀ name, t.line = some name → Spoken a log s.talk t name
  theirs : ∀ t ∈ s.talk, t.who = .person → t.hearing = .heard ∧ t.id < s.nextId
    ∧ (t.plain.isEmpty = false → ∃ text seen, .took (.said text t.plain seen) ∈ log)
  question : ∀ q, s.question = some q → Open a log s.talk q
  thought : ∀ t q, s.thought = some t → t.question = some q → BeingRead a log s.talk t q
  notes : ∀ t notes, s.thought = some t → t.notes = some notes → .took (.noted t.id notes) ∈ log
  known : ∀ k ∈ s.known, Backed a log k
  runs : ∀ r ∈ s.runs, .did (.run r.id r.fact r.inputs) ∈ log
  failures : ∀ x ∈ s.failures, ∃ inputs, .did (.run x.id x.fact inputs) ∈ log
  fresh : ∀ id fact inputs, .did (.run id fact inputs) ∈ log → id < s.nextId
  single : ∀ id fact fact' inputs inputs', .did (.run id fact inputs) ∈ log →
    .did (.run id fact' inputs') ∈ log → fact = fact'
  started : ∀ id fact inputs, .did (.run id fact inputs) ∈ log → a.isAct fact = true →
    (∃ o, o.unclear = false ∧ [.did (.run id fact inputs), .took (.ran id o)] <+ log)
      ∨ (∃ r ∈ s.runs, r.id = id ∧ r.fact = fact ∧ r.aside = false ∧ r.late = false)
      ∨ (∃ x ∈ s.failures, x.id = id ∧ x.fact = fact ∧ x.broke = true)
  past : Past (Justified a) log

section
variable {a : Agent} {log more : List Entry} {talk : List Turn}

theorem Answers.mono {turn : Nat} {words : String} (h : Answers log talk turn words)
    (sub : log <+ more) : Answers more talk turn words :=
  fun u hu yes => (h u hu yes).mono sub

theorem Spoken.mono {t : Turn} {name : String} (h : Spoken a log talk t name) (sub : log <+ more) :
    Spoken a more talk t name := by
  obtain ⟨f, line, find, spoken, core, text, said, after⟩ := h
  exact ⟨f, line, find, spoken, core, text, sub.subset said, after.mono sub⟩

theorem Open.mono {q : Question} (h : Open a log talk q) (sub : log <+ more) : Open a more talk q := by
  obtain ⟨words, heard, put, h, after⟩ := h
  exact ⟨words, heard, put, h.trans sub, after.mono sub⟩

theorem BeingRead.mono {t : Thought} {q : Question} (h : BeingRead a log talk t q)
    (sub : log <+ more) : BeingRead a more talk t q := by
  obtain ⟨spoken, words, heard, prompt, parts, put, after, thinks, yes, some_, said⟩ := h
  exact ⟨spoken, words, heard, prompt, parts, put, after.mono sub, thinks.trans sub,
    fun r => (yes r).trans sub,
    some_, fun part hp => (said part hp).imp (fun r => r.mono sub) id⟩

end

/-- The log as it stands in the middle of a step. -/
def during (before : List Entry) (e : Event) (s : State) : List Entry :=
  before ++ .took e :: s.out.map .did

section
variable {a : Agent}

theorem during_did (before : List Entry) (e : Event) (s : State) (x : Effect) :
    before ++ .took e :: (s.out ++ [x]).map .did = during before e s ++ [.did x] := by
  simp [during]

theorem during_first {before : List Entry} {e : Event} {s : State} (first : s.out = []) :
    during before e s = before ++ [.took e] := by simp [during, first]

/-- Anything that adds to the log, and starts nothing. -/
theorem Holds.did {log : List Entry} {s : State} (h : Holds a log s) (x : Entry)
    (other : ∀ id fact inputs, x ≠ .did (.run id fact inputs)) : Holds a (log ++ [x]) s := by
  have sub : log <+ log ++ [x] := List.sublist_append_left _ _
  have ran : ∀ {id fact inputs}, .did (.run id fact inputs) ∈ log ++ [x] →
      .did (.run id fact inputs) ∈ log := by
    intro id fact inputs hx
    rcases List.mem_append.mp hx with hx | hx
    · exact hx
    · exact absurd (List.mem_singleton.mp hx).symm (other _ _ _)
  constructor
  case talk =>
    exact fun t ht saying name line => (h.talk t ht saying name line).mono sub
  case theirs =>
    intro t ht who
    obtain ⟨heard, id, said⟩ := h.theirs t ht who
    refine ⟨heard, id, fun real => ?_⟩
    obtain ⟨text, seen, said⟩ := said real
    exact ⟨text, seen, sub.subset said⟩
  case question =>
    exact fun q hq => (h.question q hq).mono sub
  case thought => exact fun t q ht hq => (h.thought t q ht hq).mono sub
  case notes => exact fun t notes ht hn => sub.subset (h.notes t notes ht hn)
  case known => exact fun k hk => (h.known k hk).mono sub
  case runs => exact fun r hr => sub.subset (h.runs r hr)
  case failures =>
    intro x hx
    obtain ⟨inputs, h⟩ := h.failures x hx
    exact ⟨inputs, sub.subset h⟩
  case fresh => exact fun id fact inputs hx => h.fresh id fact inputs (ran hx)
  case single =>
    exact fun id fact fact' inputs inputs' hx hy => h.single id fact fact' _ _ (ran hx) (ran hy)
  case started =>
    intro id fact inputs hx act
    rcases h.started id fact inputs (ran hx) act with ⟨o, clear, h⟩ | h | h
    · exact .inl ⟨o, clear, h.trans sub⟩
    · exact .inr (.inl h)
    · exact .inr (.inr h)
  case past =>
    refine h.past.snoc ?_
    unfold Justified
    split
    · exact absurd rfl (other _ _ _)
    · trivial

theorem Asked.heard {fact : String} {inputs : List Input} {turn : Nat} {words text : String}
    {heard : Event} (h : Asked a fact inputs turn words text heard) :
    heard = .heard turn ∨ heard = .cut turn text := by
  obtain ⟨f, line, button, _, _, _, how⟩ := h
  rcases how with ⟨h, _⟩ | ⟨h, _⟩
  · exact .inl h
  · exact .inr h

end

end Penny
