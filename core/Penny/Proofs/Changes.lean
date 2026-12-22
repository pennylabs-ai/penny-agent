import Penny.Proofs.Log
import Penny.Proofs.Known

/-!
# Everything the engine does is one of a few changes

`step` is long, because conversations are. But only a few things in it matter for safety. `Change`
lists them, each with the condition under which it is made, and `step_changes` proves that a step is
nothing but a series of these changes. The guarantees are then proved about them, one by one,
and hold for whatever the rest of the engine is changed into, as long as `step_changes` does.
-/

namespace Penny

/-- Nothing that a guarantee speaks of has changed. -/
structure Same (s t : State) : Prop where
  known : t.known = s.known := by rfl
  runs : t.runs = s.runs := by rfl
  failures : t.failures = s.failures := by rfl
  talk : t.talk = s.talk := by rfl
  question : t.question = s.question := by rfl
  thought : t.thought = s.thought := by rfl
  person : t.person = s.person := by rfl
  nextId : t.nextId = s.nextId := by rfl
  out : t.out = s.out := by rfl

/-- Effects that say nothing, start nothing and ask nothing. -/
def Effect.minor : Effect → Bool
  | .forget _ | .close _ | .hush | .wake _ | .handoff _ | .leave => true
  | _ => false

/-- It broke, or we do not know: application code may have done something or not. -/
def Outcome.unclear : Outcome → Bool
  | .broke _ => true
  | _ => false

/-- The exact words of a fact, if it has any. -/
def Fact.spoken (f : Fact) : Option Line :=
  match f.how with
  | .say line => some line
  | .confirm line _ => some line
  | _ => none

/-- A yes of the person. -/
def Event.isYes : Event → Bool
  | .pressed yes _ => yes
  | .read _ reading => reading == .yes
  | _ => false

/-- The person has finished what they had to say. -/
def Event.ends : Event → Bool
  | .said _ _ _ | .pressed _ _ => true
  | _ => false

/-- This is what the note says about `fact`. If that is picked from a list, then the note only names
the choice, and the rest of the value comes from the list. -/
def Means (a : Agent) (fact : String) (value : Value) (n : Note) : Prop :=
  n.fact = fact ∧ value.text = n.value.text ∧ (value = { n.value with items := [] }
    ∨ ∃ f ∈ a.facts, f.name = fact ∧ ∃ list, f.how = .pick list)

/-- The model has handed in a note with this value. If it counts as heard, then the note comes with
words that the person has used. -/
def Noting (a : Agent) (s : State) (fact : String) (value : Value) (trust : Trust) : Prop :=
  ∃ t notes n, s.thought = some t ∧ t.notes = some notes ∧ n ∈ notes.all ∧ Means a fact value n
    ∧ (trust = .heard → ∃ first, quoted s.talk first n.quote = true)

/-- The ways in which the engine learns something, other than by a yes. -/
inductive Origin (a : Agent) (e : Event) (s : State) (k : Known) : Prop
  /-- The model noted it, and never as more than what the person said. What it needs was there. If it
  was picked, then it is one of the choices. -/
  | noted (f : Fact) (mem : f ∈ a.facts) (name : k.fact = f.name) (opens : f.open = true)
      (trust : k.trust ≠ .verified) (noting : Noting a s k.fact k.value k.trust)
      (met : f.metBy k.inputs = true) (soft : k.firm = false)
      (offered : ∀ list, f.how = .pick list → ∃ x ∈ s.known, x.fact = list
        ∧ ∃ item ∈ x.value.items, k.value = item.value)
  /-- Application code reported it. What was looked up is good for as long as all that the code was
  handed is. What was done stays done. -/
  | found (r : Run) (mem : r ∈ s.runs) (name : k.fact = r.fact) (first : s.out = [])
      (event : e = .ran r.id (.ok k.value)) (real : r.aside = false)
      (f : Fact) (how : a.find k.fact = some f) (work : f.work.isSome = true)
      (trust : k.trust = .verified) (firm : k.firm = f.acts)
      (inputs : f.acts = false → k.inputs = r.inputs)
  /-- They have heard all of a line that wants no yes. -/
  | told (t : Turn) (mem : t ∈ s.talk) (saying : t.hearing = .saying)
      (line : t.line = some k.fact) (first : s.out = []) (event : e = .heard t.id)
      (f : Fact) (words : Line) (found : a.find k.fact = some f) (how : f.how = .say words)
      (inputs : k.inputs = t.inputs) (trust : k.trust = .verified) (soft : k.firm = false)
  /-- The application supplied it. -/
  | given (f : Fact) (found : a.find k.fact = some f) (how : f.how = .given)
      (event : e = .told k.fact (some k.value)) (trust : k.trust = .verified) (soft : k.firm = false)

/-- An entry that was only supposed, for a what-if. It is no better than one that was noted: it does
not pass for verified, and if it was picked, then it is one of the choices. -/
structure Supposed (a : Agent) (s : State) (k : Known) : Prop where
  low : k.trust ≠ .verified
  noting : Noting a s k.fact k.value k.trust
  plain : k.value.items = []
  soft : k.firm = false
  offered : ∃ f ∈ a.facts, k.fact = f.name ∧ f.open = true ∧ f.metBy k.inputs = true
    ∧ ∀ list, f.how = .pick list →
      ∃ x ∈ s.known, x.fact = list ∧ ∃ item ∈ x.value.items, k.value = item.value

/-- We know `k`, though it may have been used or replaced since. -/
def Stands (s : State) (k : Known) : Prop :=
  ∃ x ∈ s.known, x.fact = k.fact ∧ x.value = k.value ∧ x.trust = k.trust ∧ x.inputs = k.inputs
    ∧ x.firm = k.firm

/-- Words of the person are never on their way: they stay what they were, and are only added when
the person has said them. -/
def Heard (e : Event) (s : State) (t : Turn) : Prop :=
  t ∈ s.talk ∨ (∃ x ∈ s.talk, x.who = .person ∧ x.hearing = .saying)
    ∨ (t.hearing = .heard ∧ t.id < s.nextId
      ∧ (t.plain.isEmpty = false → s.out = [] ∧ e = .said t.text t.plain t.seen))

/-- A change, and how many times a yes of the person was taken in by it. -/
inductive Change (a : Agent) (e : Event) : Nat → State → State → Prop
  | other {s t : State} (same : Same s t) : Change a e 0 s t
  | signal (s : State) (x : Effect) (minor : x.minor = true) :
      Change a e 0 s { s with out := s.out ++ [x] }
  | number (s : State) (n : Nat) (more : s.nextId ≤ n) : Change a e 0 s { s with nextId := n }
  /-- The person starts or stops talking. They cannot start after we have said something. -/
  | person (s : State) (b : Bool) (first : b = true → ∀ id text, Effect.say id text ∉ s.out)
      (last : b = false → e.ends = true) :
      Change a e 0 s { s with person := b }
  /-- Exact words. If they are a line of the configuration, they are just that, filled in. -/
  | say (s : State) (t : Turn) (silent : s.person = false) (ours : t.who = .agent)
      (id : t.id = s.nextId)
      (exact : ∀ name, t.line = some name → ∃ f line, a.find name = some f
        ∧ f.spoken = some line ∧ t.text = fill line t.inputs
        ∧ t.core = fill (gist line) t.inputs) :
      Change a e 0 s { s with talk := s.talk ++ [t], out := s.out ++ [.say t.id t.text] }
  /-- Words of the model. -/
  | voice (s : State) (id : Nat) (text : String) (silent : s.person = false) :
      Change a e 0 s { s with out := s.out ++ [.say id text] }
  /-- What was said is added to, heard, cut off or left out. Our exact words stay what they were for
  as long as they are on their way. -/
  | talk (s : State) (ts : List Turn)
      (old : ∀ t ∈ ts, t.hearing = .saying → t.line = none ∨ t ∈ s.talk)
      (theirs : ∀ t ∈ ts, t.who = .person → Heard e s t) :
      Change a e 0 s { s with talk := ts }
  /-- Application code is started, with values that meet all its needs. They are read from a notebook
  in which everything is known, or supposed for a what-if. If the code changes something, then these
  are all values that we know, a yes among them is used up, and no earlier start of it is still open. -/
  | launch (s : State) (f : Fact) (r : Run) (known read : List Known) (found : a.find f.name = some f)
      (id : r.id = s.nextId) (name : r.fact = f.name) (new : r.late = false) (met : f.metBy r.inputs = true)
      (own : ∀ k ∈ read, Stands s k ∨ Supposed a s k)
      (real : ∀ i ∈ r.inputs, ∃ k, look read i.fact = some k ∧ k.value = i.value ∧ k.trust = i.trust)
      (acts : f.acts = true →
        r.aside = false ∧ r.inputs = agreed a s.known (f.gather s.known)
        ∧ known = forget s.known ((r.inputs.filter fun i => a.isConfirm i.fact).map fun i => i.fact)
        ∧ (∀ x ∈ s.runs, x.fact = f.name → x.aside = true ∨ x.late = true)
        ∧ ∀ x ∈ s.failures, x.fact = f.name → x.broke = false)
      (looks : f.acts = false → known = s.known) :
      Change a e 0 s
        { s with
          nextId := s.nextId + 1
          runs := s.runs ++ [r]
          known := known
          out := s.out ++ [.run r.id f.name r.inputs] }
  /-- Runs end, run late or fail. Only a clear answer makes one go without a trace. -/
  | runs (s : State) (runs : List Run) (failures : List Failure)
      (old : ∀ r ∈ runs, ∃ x ∈ s.runs, x.id = r.id ∧ x.fact = r.fact ∧ x.inputs = r.inputs)
      (named : ∀ x ∈ failures, (∃ y ∈ s.failures, y.id = x.id ∧ y.fact = x.fact)
        ∨ ∃ r ∈ s.runs, r.id = x.id ∧ r.fact = x.fact)
      (kept : ∀ r ∈ s.runs, r.aside = false → r.late = false → a.isAct r.fact = true →
        (∃ x ∈ runs, x.id = r.id ∧ x.fact = r.fact ∧ x.aside = false ∧ x.late = false)
        ∨ (∃ x ∈ failures, x.id = r.id ∧ x.broke = true)
        ∨ (s.out = [] ∧ ∃ o, e = .ran r.id o ∧ o.unclear = false))
      (stuck : ∀ x ∈ s.failures, x.broke = true →
        (∃ y ∈ failures, y.id = x.id ∧ y.broke = true)
        ∨ (s.out = [] ∧ ∃ o, e = .ran x.id o ∧ o.unclear = false)) :
      Change a e 0 s { s with runs := runs, failures := failures }
  | learn (s : State) (k : Known) (origin : Origin a e s k) :
      Change a e 0 s { s with known := learn s.known k }
  | forget (s : State) (keep : Known → Bool) :
      Change a e 0 s { s with known := s.known.filter keep }
  /-- What was looked up is out of date, and what was chosen has been used. -/
  | retire (s : State) (facts : List String) :
      Change a e 0 s { s with known := retire s.known facts }
  /-- The model is asked. If they have replied to a question, that is read by itself: the question as
  they heard it, and what they said since. The last of it may still be a guess. -/
  | think (s : State) (t : Thought) (prompt : Prompt) (x : Option Exchange) (unread : t.reading = none)
      (blank : t.notes = none)
      (question : ∀ q, t.question = some q → a.wantsButton q.fact = false ∧ s.question = some q
        ∧ ∃ parts, parts ≠ [] ∧ x = some { question := q.text, reply := " ".intercalate parts }
          ∧ ∀ part ∈ parts, (∃ u ∈ s.talk, u.answers q.turn = true ∧ u.text = part)
            ∨ (t.guess.isSome = true ∧ part = t.draft)) :
      Change a e 0 s { s with thought := some t, out := s.out ++ [.think t.id prompt x] }
  | unthink (s : State) : Change a e 0 s { s with thought := none }
  /-- A reply that was being read when the model was cut off still belongs to its question. -/
  | reopen (s : State) (t : Thought) (q : Question) (thought : s.thought = some t)
      (question : t.question = some q) : Change a e 0 s { s with question := some q }
  /-- A guess is only taken for what they said once they have said just that. -/
  | mind (s : State) (t u : Thought) (thought : s.thought = some t) (id : u.id = t.id)
      (question : u.question = t.question ∨ u.question = none)
      (reading : u.reading = t.reading)
      (notes : u.notes = t.notes ∨ u.notes = none
        ∨ ∃ all, u.notes = some all ∧ e = .noted t.id all)
      (guess : (u.guess = t.guess ∧ u.draft = t.draft) ∨ (u.guess = none ∧ (u.question.isSome = true →
        ∃ plain seen, plain.isEmpty = false ∧ e = .said t.draft plain seen))) :
      Change a e 0 s { s with thought := some u }
  /-- How their reply was read. -/
  | read (s : State) (t : Thought) (reading : Reading) (thought : s.thought = some t)
      (first : s.out = []) (event : e = .read t.id reading) (unread : t.reading = none) :
      Change a e (if e.isYes then 1 else 0) s
        { s with thought := some { t with reading := some reading } }
  /-- They heard all the values in a line that wants a yes, so it is a question now. -/
  | put (s : State) (t : Turn) (q : Question) (f : Fact) (line : Line) (button : Bool)
      (mem : t ∈ s.talk) (saying : t.hearing = .saying) (first : s.out = [])
      (event : (e = .heard t.id ∧ q.text = t.text)
        ∨ (e = .cut t.id q.text ∧ Text.has q.text t.core = true))
      (is : t.line = some q.fact) (found : a.find q.fact = some f) (how : f.how = .confirm line button)
      (turn : q.turn = t.id) (inputs : q.inputs = t.inputs) :
      Change a e 0 s { s with question := some q }
  | unask (s : State) : Change a e 0 s { s with question := none }
  /-- A yes from a button. -/
  | pressed (s : State) (q : Question) (k : Known) (question : s.question = some q)
      (event : e = .pressed true q.turn) (fact : k.fact = q.fact) (inputs : k.inputs = q.inputs)
      (trust : k.trust = .verified) (soft : k.firm = false) :
      Change a e 1 s { s with question := none, known := learn s.known k }
  /-- A yes that was read. -/
  | agreed (s : State) (t : Thought) (q : Question) (k : Known) (thought : s.thought = some t)
      (question : t.question = some q) (yes : t.reading = some .yes) (sure : t.guess = none)
      (fact : k.fact = q.fact) (inputs : k.inputs = q.inputs) (trust : k.trust = .heard)
      (soft : k.firm = false) :
      Change a e 0 s
        { s with
          question := none
          thought := some { t with question := none }
          known := learn s.known k }

/-- A series of changes, and how many yeses it takes in. -/
inductive Changes (a : Agent) (e : Event) : Nat → State → State → Prop
  | refl (s : State) : Changes a e 0 s s
  | tail {m n : Nat} {s t u : State} (cs : Changes a e m s t) (c : Change a e n t u) :
      Changes a e (m + n) s u

namespace Changes

variable {a : Agent} {e : Event}

theorem trans {m n : Nat} {s t u : State} (h : Changes a e m s t)
    (k : Changes a e n t u) : Changes a e (m + n) s u := by
  induction k with
  | refl => exact h
  | tail _ c ih => rw [← Nat.add_assoc]; exact .tail (ih h) c

theorem one {n : Nat} {s t : State} (c : Change a e n s t) : Changes a e n s t := by
  have := Changes.tail (.refl s) c
  rwa [Nat.zero_add] at this

theorem same {s t : State} (h : Same s t) : Changes a e 0 s t := one (.other h)

theorem then_ {m : Nat} {s t u : State} (h : Changes a e m s t) (k : Changes a e 0 t u) :
    Changes a e m s u := trans h k

theorem first {m : Nat} {s t u : State} (h : Changes a e 0 s t) (k : Changes a e m t u) :
    Changes a e m s u := by
  have := trans h k
  rwa [Nat.zero_add] at this

end Changes

end Penny
