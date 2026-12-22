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

/-- We said the line of `fact`, with these values filled in, and they heard it: all of it, or at
least as far as its last value. `text` is what they heard. -/
def Asked (a : Agent) (fact : String) (inputs : List Input) (turn : Nat) (text : String)
    (entries : List Entry) : Prop :=
  ∃ f line button heard, a.find fact = some f ∧ f.how = .confirm line button
    ∧ entries = [.did (.say turn (fill line inputs)), .took heard]
    ∧ ((heard = .heard turn ∧ text = fill line inputs)
      ∨ (heard = .cut turn text ∧ Text.has text (fill (gist line) inputs) = true))

/-- They said yes to exactly this. We asked, they heard it, and then they either pressed the button
of that question, or said something that a model read as a yes. It was shown nothing but the question
as they heard it and their reply, and a question that wants a button is never read this way. -/
def Agreed (a : Agent) (log : List Entry) (fact : String) (inputs : List Input) : Prop :=
  ∃ turn text asked, Asked a fact inputs turn text asked ∧
    (asked ++ [.took (.pressed true turn)] <+ log
      ∨ a.wantsButton fact = false ∧ ∃ id prompt reply,
          asked ++ [.did (.think id prompt (some { question := text, reply := reply })),
            .took (.read id .yes)] <+ log)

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
  /-- They said yes to it. -/
  | agreed (inputs : List Input) (yes : Agreed a log fact inputs)

/-- An entry of the notebook has the evidence it needs. -/
structure Backed (a : Agent) (log : List Entry) (k : Known) : Prop where
  sure : k.trust = .verified → Vouched a log k.fact k.value
  yes : a.isConfirm k.fact = true → k.firm = false ∧ Agreed a log k.fact k.inputs
  pick : ∀ f list, a.find k.fact = some f → f.how = .pick list →
    ∃ v, Vouched a log list v ∧ ∃ item ∈ v.items, k.value = item.value
  closed : ∀ f, a.find k.fact = some f → f.open = false → f.confirms = false → k.trust = .verified

/-! ## More log is more evidence -/

section
variable {a : Agent} {log more : List Entry}

theorem Agreed.mono {fact : String} {inputs : List Input} (h : Agreed a log fact inputs)
    (sub : log <+ more) : Agreed a more fact inputs := by
  obtain ⟨turn, text, asked, put, h⟩ := h
  refine ⟨turn, text, asked, put, ?_⟩
  rcases h with h | ⟨spoken, id, prompt, reply, h⟩
  · exact .inl (h.trans sub)
  · exact .inr ⟨spoken, id, prompt, reply, h.trans sub⟩

theorem Vouched.mono {fact : String} {value : Value} (h : Vouched a log fact value)
    (sub : log <+ more) : Vouched a more fact value := by
  cases h with
  | given h => exact .given (sub.subset h)
  | found id inputs h => exact .found id inputs (h.trans sub)
  | told f line id inputs find how h => exact .told f line id inputs find how (h.trans sub)
  | agreed inputs h => exact .agreed inputs (h.mono sub)

theorem Backed.mono {k : Known} (h : Backed a log k) (sub : log <+ more) : Backed a more k where
  sure v := (h.sure v).mono sub
  yes c := ⟨(h.yes c).1, (h.yes c).2.mono sub⟩
  pick f list find how := by
    obtain ⟨v, backed, item⟩ := h.pick f list find how
    exact ⟨v, backed.mono sub, item⟩
  closed := h.closed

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
    have := List.flatMap_eq_nil_iff.mp needs [{ fact := list }] (by simp [Fact.allNeeds, how])
    simp [found] at this
  | some g =>
    refine ⟨g, rfl, ?_⟩
    unfold howProblems at shape
    simp only [how, found] at shape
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
  /-- If there is a yes among it, then all the rest was in the question, with the same values. -/
  yes : a.isAct fact = true → ∀ yes ∈ inputs, a.isConfirm yes.fact = true →
    ∃ covered, Agreed a before yes.fact covered
      ∧ ∀ i ∈ inputs, i.fact = yes.fact
        ∨ ∃ x ∈ covered, x.fact = i.fact ∧ x.value.data = i.value.data
  /-- What was picked is one of the choices that the application supplied. -/
  pick : a.isAct fact = true → ∀ i ∈ inputs, ∀ f list, a.find i.fact = some f → f.how = .pick list →
    ∃ v, Vouched a before list v ∧ ∃ item ∈ v.items, i.value = item.value
  /-- Every earlier start of the same act has been answered, and not with "it broke". -/
  clear : a.isAct fact = true → ∀ id inputs, .did (.run id fact inputs) ∈ before →
    ∃ o, o.unclear = false ∧ [.did (.run id fact inputs), .took (.ran id o)] <+ before

def Justified (a : Agent) (before : List Entry) : Entry → Prop
  | .did (.run _ fact inputs) => Handed a before fact inputs
  | _ => True

structure Holds (a : Agent) (log : List Entry) (s : State) : Prop where
  talk : ∀ t ∈ s.talk, t.hearing = .saying → ∀ name, t.line = some name → ∃ f line,
    a.find name = some f ∧ f.spoken = some line ∧ t.core = fill (gist line) t.inputs
      ∧ t.text = fill line t.inputs ∧ .did (.say t.id t.text) ∈ log
  question : ∀ q, s.question = some q →
    ∃ asked, Asked a q.fact q.inputs q.turn q.text asked ∧ asked <+ log
  thought : ∀ t q, s.thought = some t → t.question = some q → a.wantsButton q.fact = false
    ∧ ∃ asked prompt reply, Asked a q.fact q.inputs q.turn q.text asked
      ∧ asked ++ [.did (.think t.id prompt (some { question := q.text, reply := reply }))] <+ log
      ∧ (t.reading = some .yes →
          asked ++ [.did (.think t.id prompt (some { question := q.text, reply := reply })),
            .took (.read t.id .yes)] <+ log)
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
    intro t ht saying name line
    obtain ⟨f, l, find, spoken, core, text, said⟩ := h.talk t ht saying name line
    exact ⟨f, l, find, spoken, core, text, sub.subset said⟩
  case question =>
    intro q hq
    obtain ⟨asked, put, h⟩ := h.question q hq
    exact ⟨asked, put, h.trans sub⟩
  case thought =>
    intro t q ht hq
    obtain ⟨spoken, asked, prompt, reply, put, thinks, yes⟩ := h.thought t q ht hq
    exact ⟨spoken, asked, prompt, reply, put, thinks.trans sub, fun r => (yes r).trans sub⟩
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

theorem asked_last {fact : String} {inputs : List Input} {turn : Nat} {text : String}
    {asked : List Entry} (h : Asked a fact inputs turn text asked) : ∃ front heard,
      asked = front ++ [.took heard] ∧ (heard = .heard turn ∨ heard = .cut turn text) := by
  obtain ⟨f, line, button, heard, _, _, rfl, how⟩ := h
  refine ⟨[_], heard, rfl, ?_⟩
  rcases how with ⟨h, _⟩ | ⟨h, _⟩
  · exact .inl h
  · exact .inr h

end

end Penny
