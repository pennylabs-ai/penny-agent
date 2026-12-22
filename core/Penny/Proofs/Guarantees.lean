import Penny.Proofs.Invariant

/-!
# The guarantees

Each theorem is about a whole conversation: any agent that passed the check, any events at all, in any
order and at any time. A model that is wrong, slow, or talked into something, and a person who lies,
are just other events. What the proofs do not cover is said in `docs/guarantees.md`.
-/

namespace Penny

open scoped List

variable {a : Agent}

/-- To prove something of every conversation, prove it of every change. `J` may count the yeses that
were taken in so far. -/
theorem play_induction {I : List Entry → State → Prop} {J : List Entry → Event → Nat → State → Prop}
    (start : I [] {})
    (enter : ∀ log e s, I log s → J log e 0 { s with out := [] })
    (change : ∀ log e m n s t, J log e m s → Change a e n s t → J log e (m + n) t)
    (leave : ∀ log e n s, n ≤ e.yeses → J log e n s → I (during log e s) s)
    (events : List (Time × Event)) : I (play a events).2 (play a events).1 := by
  have changes : ∀ log e n s t, J log e 0 s → Changes a e n s t → J log e n t := by
    intro log e n s t h cs
    induction cs with
    | refl => exact h
    | tail _ c ih => exact change _ _ _ _ _ _ (ih h) c
  have : ∀ (events : List (Time × Event)) (sofar : State × List Entry), I sofar.2 sofar.1 →
      I (events.foldl (playOne a) sofar).2 (events.foldl (playOne a) sofar).1 := by
    intro events
    induction events with
    | nil => exact fun _ h => h
    | cons x rest ih =>
      intro sofar h
      refine ih _ ?_
      obtain ⟨n, few, cs⟩ := step_changes a x.1 x.2 sofar.1
      exact leave _ _ n _ few (changes _ _ _ _ _ (enter _ _ _ h) cs)
  exact this events ({}, []) start

theorem holds (ok : Checked a) (events : List (Time × Event)) :
    Holds a (play a events).2 (play a events).1 := by
  refine play_induction (I := Holds a) (J := fun log e _ s => Holds a (during log e s) s)
    ?_ ?_ ?_ (fun _ _ _ _ _ h => h) events
  · exact {
      talk := by simp, theirs := by simp, question := by simp, thought := by simp, notes := by simp
      known := by simp, runs := by simp
      failures := by simp, fresh := by simp, single := by simp, started := by simp
      past := .nil }
  · intro log e s h
    rw [during_first rfl]
    exact (h.did (.took e) (by simp)).outs []
  · exact fun _ _ _ _ _ _ h c => change_holds ok h c

/-- Application code was started for `fact` with `inputs`, and `before` is all that had happened. -/
def Started (a : Agent) (events : List (Time × Event)) (before : List Entry) (fact : String)
    (inputs : List Input) : Prop :=
  ∃ id, before ++ [.did (.run id fact inputs)] <+: (play a events).2

theorem handed (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) : Handed a before fact inputs := by
  obtain ⟨id, h⟩ := h
  exact (holds ok events).past _ _ h

/-! ## 1. The gate -/

/-- **Application code runs only when everything it needs is met**, by the very values that it is
handed: trusted enough, and within the limits. Every value that passes for verified came from the
application, or from a button that the person pressed, or is a line that they heard. Every value that
passes for heard is a yes, or was noted with words that the person had really used. -/
theorem gate (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) :
    (∃ f, a.find fact = some f ∧ ∀ group ∈ f.allNeeds, ∃ way ∈ group, ∀ n ∈ way, ∃ i ∈ inputs,
        i.fact = n.fact ∧ i.trust.covers n.trust = true ∧ n.test.passes i.value = true)
      ∧ (∀ i ∈ inputs, i.trust = .verified → Vouched a before i.fact i.value)
      ∧ ∀ i ∈ inputs, i.trust = .heard →
          a.isConfirm i.fact = true ∨ Quoted before i.fact i.value := by
  have h := handed ok h
  obtain ⟨f, find, met⟩ := h.met
  refine ⟨⟨f, find, fun group hg => ?_⟩, h.sure, h.said⟩
  obtain ⟨way, hw, met⟩ := List.any_eq_true.mp (List.all_eq_true.mp met group hg)
  refine ⟨way, hw, fun n hn => ?_⟩
  obtain ⟨i, hi, good⟩ := List.any_eq_true.mp (List.all_eq_true.mp met n hn)
  simp only [Bool.and_eq_true, beq_iff_eq] at good
  exact ⟨i, hi, good.1.1, good.1.2, good.2⟩

/-! ## 2. Consent -/

/-- **An act that needs a yes has one, to exactly what it does.** The question was said and heard, the
person agreed to it, and the yes covers every value that the act is handed, unchanged. That the
question names those that came from the person or the model is `Checked.named`. -/
theorem consent (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) (act : a.isAct fact = true)
    {f : Fact} (find : a.find fact = some f) {n : Need} (needs : [[n]] ∈ f.allNeeds)
    (confirm : a.isConfirm n.fact = true) :
    ∃ covered, Agreed a before n.fact covered
      ∧ ∀ i ∈ inputs, i.fact = n.fact
        ∨ ∃ x ∈ covered, x.fact = i.fact ∧ x.value.data = i.value.data := by
  obtain ⟨⟨g, find', met⟩, _⟩ := gate ok h
  rw [find] at find'; cases find'
  obtain ⟨way, hw, met⟩ := met [[n]] needs
  rw [List.mem_singleton.mp hw] at met
  obtain ⟨yes, hy, name, _⟩ := met n (by simp)
  rw [← name] at confirm ⊢
  exact (handed ok h).yes act yes hy confirm

/-- A question that wants a button takes nothing else for a yes, whatever a model makes of their
words. -/
theorem button {log : List Entry} {fact : String} {inputs : List Input}
    (h : Agreed a log fact inputs) (wants : a.wantsButton fact = true) :
    Pressed a log fact inputs := by
  rcases h with h | ⟨spoken, _⟩
  · exact h
  · rw [wants] at spoken; cases spoken

/-! ## 3. One yes, one act -/

/-- This act was started with a yes. -/
def Entry.onYes (a : Agent) : Entry → Bool
  | .did (.run _ fact inputs) => a.isAct fact && inputs.any fun i => a.isConfirm i.fact
  | _ => false

/-- This may be a yes. -/
def Entry.isYes : Entry → Bool
  | .took e => e.isYes
  | _ => false

/-- A yes that has been read, but not yet been acted on. -/
def waiting (s : State) : Nat :=
  match s.thought with
  | some t => if t.question.isSome && t.reading == some .yes then 1 else 0
  | none => 0

/-- The yeses that have not been used yet. -/
def unused (a : Agent) (s : State) : Nat :=
  (s.known.countP fun k => a.isConfirm k.fact) + waiting s

theorem countP_filter_le {α : Type} (p q : α → Bool) (l : List α) :
    (l.filter q).countP p ≤ l.countP p := (List.filter_sublist (p := q)).countP_le

theorem countP_filter_lt {α : Type} {p q : α → Bool} {x : α} : ∀ {l : List α}, x ∈ l → p x = true →
    q x = false → (l.filter q).countP p + 1 ≤ l.countP p := by
  intro l
  induction l with
  | nil => exact fun h => nomatch h
  | cons y rest ih =>
    intro mem hp hq
    rcases List.mem_cons.mp mem with rfl | mem
    · simp only [List.filter_cons, hq, Bool.false_eq_true, ↓reduceIte, List.countP_cons, hp]
      exact Nat.add_le_add_right (countP_filter_le _ _ _) 1
    · have := ih mem hp hq
      simp only [List.filter_cons, List.countP_cons]
      split
      · simp only [List.countP_cons]; omega
      · omega

theorem learn_count {known : List Known} {k : Known} {p : Known → Bool} :
    (learn known k).countP p ≤ known.countP p + (if p k then 1 else 0) := by
  unfold learn
  rw [List.countP_cons]
  exact Nat.add_le_add_right (countP_filter_le _ _ _) _

/-- What the engine learns, other than by a yes, is no yes. -/
theorem origin_plain (ok : Checked a) {e : Event} {s : State} {k : Known} (h : Origin a e s k) :
    a.isConfirm k.fact = false := by
  cases h with
  | noted f mem name opens =>
    rw [name, isConfirm_of (ok.unique mem)]
    unfold Fact.open at opens
    unfold Fact.confirms
    split at opens <;> simp_all
  | found r mem name first event real f how work =>
    rw [isConfirm_of how]
    unfold Fact.work at work
    unfold Fact.confirms
    split at work <;> simp_all
  | told t mem saying line first event f words found how => simp [isConfirm_of found, Fact.confirms, how]
  | given f found how => simp [isConfirm_of found, Fact.confirms, how]

/-- **There are never more acts than yeses.** At no point have more acts been started with a yes than
the person has given. -/
theorem once (ok : Checked a) (events : List (Time × Event)) :
    (play a events).2.countP (Entry.onYes a) ≤ (play a events).2.countP Entry.isYes := by
  have budget := play_induction (a := a)
    (I := fun log s => log.countP (Entry.onYes a) + unused a s ≤ log.countP Entry.isYes)
    (J := fun log e n s =>
      (during log e s).countP (Entry.onYes a) + unused a s ≤ log.countP Entry.isYes + n)
    (by simp [unused, waiting])
    (by
      intro log e s h
      simpa [during, List.countP_append, List.countP_cons, Entry.onYes, unused, waiting] using h)
    ?_
    (by
      intro log e n s few h
      refine Nat.le_trans h ?_
      have : (during log e s).countP Entry.isYes = log.countP Entry.isYes + e.yeses := by
        have quiet : ∀ out : List Effect, (out.map Entry.did).countP Entry.isYes = 0 := by
          intro out; simp [List.countP_eq_zero, Entry.isYes]
        simp [during, List.countP_append, List.countP_cons, quiet, Entry.isYes, Event.yeses]
        rfl
      omega)
    events
  · omega
  intro log e m n s t h c
  -- For most changes it is enough that nothing was started and no yes was added.
  have easy : ∀ {t : State}, (during log e t).countP (Entry.onYes a)
        ≤ (during log e s).countP (Entry.onYes a) → unused a t ≤ unused a s + n →
      (during log e t).countP (Entry.onYes a) + unused a t ≤ log.countP Entry.isYes + (m + n) := by
    intro t _ _; omega
  have did : ∀ x : Effect, (Entry.did x).onYes a = false → ∀ t : State, t.out = s.out ++ [x] →
      (during log e t).countP (Entry.onYes a) ≤ (during log e s).countP (Entry.onYes a) := by
    intro x no t out
    unfold during
    rw [out, during_did, List.countP_append]
    simp [no, during]
  cases c with
  | other same =>
    refine easy (by unfold during; rw [same.out]; exact Nat.le_refl _) ?_
    unfold unused waiting; rw [same.known, same.thought]; exact Nat.le_refl _
  | signal _ x minor =>
    exact easy (did x (by cases x <;> simp_all [Effect.minor, Entry.onYes]) _ rfl) (Nat.le_refl _)
  | number => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | person => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | say => exact easy (did _ rfl _ rfl) (Nat.le_refl _)
  | voice => exact easy (did _ rfl _ rfl) (Nat.le_refl _)
  | talk => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | launch _ f r known find id name new met real acts looks =>
    have more : ∀ t : State, t.out = s.out ++ [.run r.id f.name r.inputs] →
        (during log e t).countP (Entry.onYes a) = (during log e s).countP (Entry.onYes a)
          + if (f.acts && r.inputs.any fun i => a.isConfirm i.fact) = true then 1 else 0 := by
      intro t out
      have one : during log e t = during log e s ++ [.did (.run r.id f.name r.inputs)] := by
        unfold during; rw [out]; exact during_did _ _ _ _
      rw [one, List.countP_append]
      simp [Entry.onYes, isAct_of find]
    rw [more _ rfl]
    have kept : (known.countP fun k => a.isConfirm k.fact)
        + (if (f.acts && r.inputs.any fun i => a.isConfirm i.fact) = true then 1 else 0)
        ≤ s.known.countP fun k => a.isConfirm k.fact := by
      cases act : f.acts with
      | false => simp [looks act]
      | true =>
        obtain ⟨_, handed, rfl, _⟩ := acts act
        split
        · rename_i some_
          obtain ⟨i, hi, confirm⟩ := List.any_eq_true.mp (by simpa using some_)
          rw [handed] at hi
          obtain ⟨k, hk, _, fact, _⟩ := mem_gather (agreed_sub hi)
          refine countP_filter_lt hk (by rw [fact]; exact confirm) ?_
          rw [← handed] at hi
          simp only [fact, Bool.not_eq_eq_eq_not, Bool.not_false, List.contains_iff_mem]
          exact List.mem_map.mpr ⟨i, List.mem_filter.mpr ⟨hi, confirm⟩, rfl⟩
        · exact countP_filter_le _ _ _
    unfold unused waiting at h ⊢
    dsimp only
    omega
  | runs => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | learn _ k origin =>
    refine easy (Nat.le_refl _) ?_
    have := learn_count (known := s.known) (k := k) (p := fun k => a.isConfirm k.fact)
    simp only [origin_plain ok origin, Bool.false_eq_true, ↓reduceIte, Nat.add_zero] at this
    exact Nat.add_le_add_right this _
  | forget _ keep =>
    exact easy (Nat.le_refl _) (Nat.add_le_add_right (countP_filter_le _ _ _) _)
  | think _ x prompt exchange unread =>
    refine easy (did _ rfl _ rfl) ?_
    simp [unused, waiting, unread]
  | unthink => exact easy (Nat.le_refl _) (by simp [unused, waiting])
  | retire _ facts =>
    refine easy (Nat.le_refl _) (Nat.add_le_add_right (Nat.le_of_eq ?_) _)
    unfold retire
    dsimp only
    rw [List.countP_map]
    congr 1; funext k
    dsimp only [Function.comp]
    split <;> rfl
  | mind _ x y thought id question reading guess =>
    refine easy (Nat.le_refl _) ?_
    unfold unused waiting
    rcases question with same | none
    · simp [thought, same, reading]
    · simp [none]
  | read _ x reading thought first event unread =>
    subst event
    refine easy (Nat.le_refl _) ?_
    cases reading <;> simp [unused, waiting, Event.isYes, thought, unread]
    split <;> simp
  | put => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | unask => exact easy (Nat.le_refl _) (Nat.le_refl _)
  | pressed _ q k question event fact inputs trust soft =>
    refine easy (Nat.le_refl _) ?_
    have := learn_count (known := s.known) (k := k) (p := fun k => a.isConfirm k.fact)
    have : (if a.isConfirm k.fact = true then 1 else 0) ≤ 1 := by split <;> simp
    unfold unused waiting
    dsimp only
    omega
  | agreed _ x q k thought question yes sure fact inputs trust soft =>
    refine easy (Nat.le_refl _) ?_
    have := learn_count (known := s.known) (k := k) (p := fun k => a.isConfirm k.fact)
    have : (if a.isConfirm k.fact = true then 1 else 0) ≤ 1 := by split <;> simp
    simp only [unused, waiting, thought, question, yes]
    simp
    omega

/-! ## 4. Nothing is done twice by accident -/

/-- **An act that may have happened is never started again.** Before it is started once more, every
earlier start of it has been answered: it was done, or it was refused. "It broke" and "it took too
long" are no answers. -/
theorem no_repeat (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs)
    (act : a.isAct fact = true) {id : Nat} {earlier : List Input}
    (mem : .did (.run id fact earlier) ∈ before) :
    ∃ o, o.unclear = false
      ∧ [.did (.run id fact earlier), .took (.ran id o)] <+ before :=
  (handed ok h).clear act id earlier mem

/-! ## 5. Choices are real -/

/-- **What was picked is one of the choices that the application gave**, so a model cannot make up an
appointment or a product that something is then done with. This goes for what-ifs as well. -/
theorem picked (ok : Checked a) {events : List (Time × Event)} {before : List Entry} {fact : String}
    {inputs : List Input} (h : Started a events before fact inputs) {i : Input} (hi : i ∈ inputs)
    {f : Fact} {list : String} (find : a.find i.fact = some f) (how : f.how = .pick list) :
    ∃ v, Vouched a before list v ∧ ∃ item ∈ v.items, i.value = item.value :=
  (handed ok h).pick i hi f list find how

/-! ## After the end -/

theorem finish_over (now : Time) (f : Fact) (w : Work) (r : Run) (value : Value) (s : State) :
    (finish a now f w r value s).over = s.over ∧ (finish a now f w r value s).out = s.out := by
  unfold finish; exact ⟨rfl, rfl⟩

theorem onRan_over (now : Time) (id : Nat) (outcome : Outcome) (s : State) :
    (onRan a now id outcome s).over = s.over ∧ (onRan a now id outcome s).out = s.out := by
  unfold onRan
  dsimp only
  repeat' split
  all_goals first | exact ⟨rfl, rfl⟩ | exact finish_over ..

/-- After the end nothing more is said. -/
theorem step_over {now : Time} {e : Event} {s : State} (over : s.over = true) :
    (step a now e s).over = true ∧ (step a now e s).out = [] := by
  unfold step
  dsimp only
  rw [ite_eq_left over]
  split
  · rw [(onRan_over ..).1, (onRan_over ..).2]; exact ⟨over, rfl⟩
  · exact ⟨over, rfl⟩

/-! ## 6. The application has the last word -/

/-- `value` is all that is known about `fact`, and all that has been handed out in this step. -/
structure Last (fact : String) (value : Option Value) (s : State) : Prop where
  known : ∀ k ∈ s.known, k.fact = fact → value = some k.value
  out : ∀ id name inputs, .run id name inputs ∈ s.out →
    ∀ i ∈ inputs, i.fact = fact → value = some i.value

/-- Only the application can say something else about a fact that it supplies. -/
theorem change_last (ok : Checked a) {e : Event} {before : List Entry} {n : Nat} {s t : State}
    {fact : String} {value : Option Value} {f : Fact} (find : a.find fact = some f)
    (how : f.how = .given) (other : ∀ v, e = .told fact (some v) → value = some v)
    (h : Holds a (during before e s) s) (c : Change a e n s t) (l : Last fact value s) :
    Last fact value t := by
  have more : ∀ x : Effect, (∀ id name inputs, x ≠ .run id name inputs) →
      ∀ id name inputs, .run id name inputs ∈ s.out ++ [x] →
        ∀ i ∈ inputs, i.fact = fact → value = some i.value := by
    intro x plain id name inputs mem
    rcases List.mem_append.mp mem with mem | mem
    · exact l.out id name inputs mem
    · exact absurd (List.mem_singleton.mp mem).symm (plain id name inputs)
  have learned : ∀ k : Known, (k.fact = fact → value = some k.value) →
      ∀ x ∈ learn s.known k, x.fact = fact → value = some x.value := by
    intro k good x hx
    rcases learn_mem hx with rfl | hx
    · exact good
    · exact l.known x hx.1
  have asked : ∀ {q : Question} {k : Known} {turn : Nat} {words text : String} {heard : Event},
      Asked a q.fact q.inputs turn words text heard → k.fact = q.fact → k.fact ≠ fact := by
    rintro q k turn words text heard ⟨g, line, button, find', how', _⟩ same rfl
    rw [← same, find] at find'; cases find'
    rw [how] at how'; cases how'
  cases c with
  | other same => exact ⟨by rw [same.known]; exact l.known, by rw [same.out]; exact l.out⟩
  | signal _ x minor => exact ⟨l.known, more x (by rintro _ _ _ rfl; cases minor)⟩
  | say => exact ⟨l.known, more _ (by simp)⟩
  | voice => exact ⟨l.known, more _ (by simp)⟩
  | think => exact ⟨l.known, more _ (by simp)⟩
  | launch _ g r known find' id name new met real acts looks =>
    constructor
    · intro k hk
      cases act : g.acts with
      | true =>
        obtain ⟨_, _, rfl, _⟩ := acts act
        exact l.known k (forget_mem hk).1
      | false => rw [looks act] at hk; exact l.known k hk
    · intro id name inputs mem i hi same
      rcases List.mem_append.mp mem with mem | mem
      · exact l.out id name inputs mem i hi same
      · cases List.mem_singleton.mp mem
        obtain ⟨k, hk, fact', value', _⟩ := real i hi
        rw [← value']
        rcases hk with hk | supposed
        · exact l.known k hk (fact'.trans same)
        · obtain ⟨g', mem, name, opens, _⟩ := supposed.offered
          have : a.find fact = some g' := by rw [← same, ← fact', name]; exact ok.unique mem
          rw [find] at this; cases this
          simp [Fact.open, how] at opens
  | learn _ k origin =>
    refine ⟨learned k fun same => ?_, l.out⟩
    cases origin with
    | noted g mem name opens =>
      have : a.find fact = some g := by rw [← same, name]; exact ok.unique mem
      rw [find] at this; cases this
      simp [Fact.open, how] at opens
    | found r mem name first event real g how' work =>
      rw [same, find] at how'; cases how'
      simp [Fact.work, how] at work
    | told t mem saying line first event g words found how' =>
      rw [same, find] at found; cases found
      rw [how] at how'; cases how'
    | given g found how' event =>
      exact other _ (by rw [event, same])
  | forget _ keep => exact ⟨fun k hk => l.known k (List.mem_filter.mp hk).1, l.out⟩
  | retire _ facts =>
    refine ⟨fun k hk same => ?_, l.out⟩
    obtain ⟨x, hx, fact', value', _⟩ := retire_mem hk
    rw [← value']; exact l.known x hx (fact'.trans same)
  | pressed _ q k question event fact' inputs trust soft =>
    obtain ⟨words, heard, put, _⟩ := h.question q question
    exact ⟨learned k fun same => absurd same (asked put fact'), l.out⟩
  | agreed _ x q k thought question yes sure fact' inputs trust soft =>
    obtain ⟨_, words, heard, prompt, parts, put, _⟩ := h.thought x q thought question
    exact ⟨learned k fun same => absurd same (asked put fact'), l.out⟩
  | _ => exact ⟨l.known, l.out⟩

theorem changes_last (ok : Checked a) {e : Event} {before : List Entry} {n : Nat} {s t : State}
    {fact : String} {value : Option Value} {f : Fact} (find : a.find fact = some f)
    (how : f.how = .given) (other : ∀ v, e = .told fact (some v) → value = some v)
    (cs : Changes a e n s t) (h : Holds a (during before e s) s) (l : Last fact value s) :
    Holds a (during before e t) t ∧ Last fact value t := by
  induction cs with
  | refl => exact ⟨h, l⟩
  | tail _ c ih =>
    obtain ⟨h, l⟩ := ih h l
    exact ⟨change_holds ok h c, change_last ok find how other h c l⟩

theorem changes_hold (ok : Checked a) {e : Event} {before : List Entry} {n : Nat} {s t : State}
    (cs : Changes a e n s t) (h : Holds a (during before e s) s) : Holds a (during before e t) t := by
  induction cs with
  | refl => exact h
  | tail _ c ih => exact change_holds ok (ih h) c

/-- What was handed out in a step, `Last` or after the end. -/
def Settled (fact : String) (value : Option Value) (s : State) : Prop :=
  s.over = true ∨ ∀ k ∈ s.known, k.fact = fact → value = some k.value

/-- What a step hands out of `fact` is `value`. -/
def Hands (fact : String) (value : Option Value) (out : List Effect) : Prop :=
  ∀ id name inputs, .run id name inputs ∈ out → ∀ i ∈ inputs, i.fact = fact → value = some i.value

theorem enter_holds {log : List Entry} {s : State} (h : Holds a log s) (e : Event) :
    Holds a (during log e { s with out := [] }) { s with out := [] } := by
  rw [during_first rfl]
  exact (h.did (.took e) (by simp)).outs []

theorem step_last (ok : Checked a) {now : Time} {e : Event} {log : List Entry} {s : State}
    {fact : String} {value : Option Value} {f : Fact} (find : a.find fact = some f)
    (how : f.how = .given) (other : ∀ v, e ≠ .told fact v) (h : Holds a log s)
    (l : Settled fact value s) :
    Settled fact value (step a now e s) ∧ Hands fact value (step a now e s).out := by
  by_cases over : s.over = true
  · obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := e) over
    exact ⟨.inl still, by rw [out]; simp [Hands]⟩
  · have l : Last fact value { s with out := [] } := ⟨l.resolve_left over, by simp⟩
    obtain ⟨n, _, cs⟩ := step_changes a now e s
    have := (changes_last ok find how (fun v same => absurd same (other _)) cs (enter_holds h e) l).2
    exact ⟨.inr this.known, this.out⟩

/-- The step in which the application says it. -/
theorem step_told (ok : Checked a) {now : Time} {log : List Entry} {s : State}
    {fact : String} {value : Option Value} {f : Fact} (find : a.find fact = some f)
    (how : f.how = .given) (h : Holds a log s) :
    Settled fact value (step a now (.told fact value) s)
      ∧ Hands fact value (step a now (.told fact value) s).out := by
  by_cases over : s.over = true
  · obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := .told fact value) over
    exact ⟨.inl still, by rw [out]; simp [Hands]⟩
  have name := (Agent.find_mem find).2
  have start : Last fact value
      (absorb a now (.told fact value) (expire a now { s with out := [] })) := by
    unfold absorb onTold
    dsimp only
    rw [find]
    dsimp only
    cases value with
    | some v =>
      rw [how]
      refine ⟨fun k hk same => ?_, by simp [expire]⟩
      rcases learn_mem hk with rfl | hk
      · rfl
      · exact absurd (same.trans name.symm) hk.2
    | none =>
      rw [how]
      refine ⟨fun k hk same => ?_, by simp [expire]⟩
      have := (forget_mem hk).2
      rw [name] at this
      simp [same] at this
  obtain ⟨_, _, took⟩ := absorb_changes (a := a) (now := now) (.told fact value)
    (expire a now { s with out := [] }) rfl
  have held := changes_hold ok took (before := log)
    (changes_hold ok (.one (.forget _ _)) (enter_holds h (.told fact value)))
  have later : ∀ {n t}, Changes a (.told fact value) n
      (absorb a now (.told fact value) (expire a now { s with out := [] })) t →
      Last fact value t := fun cs =>
    (changes_last ok find how (by intro v same; cases same; rfl) cs held start).2
  suffices last : Last fact value (step a now (.told fact value) s) from ⟨.inr last.known, last.out⟩
  unfold step
  dsimp only
  rw [ite_eq_right over]
  generalize absorb a now (.told fact value) (expire a now { s with out := [] }) = u at later ⊢
  have late := overdue_changes (a := a) (now := now) (e := .told fact value) u
  generalize overdue a now u = v at late ⊢
  split
  · exact later late
  · have shelved : Changes a (.told fact value) 0 v (shelve a v) := .same {}
    generalize shelve a v = w at shelved ⊢
    generalize 2 * a.facts.length + w.receipts.length + w.wants.length + 4 = fuel
    have driven := drive_changes (a := a) (now := now) (e := .told fact value) fuel w
    exact later (.then_ late (.then_ shelved (.then_ driven (rest_changes _))))

/-- **The application has the last word.** From the moment it supplies a value, or takes it back,
application code is handed just that value for this fact, or none at all, until the application says
something else. Nothing that the person or the model says can bring back what was there before. -/
theorem last_word (ok : Checked a) (events later : List (Time × Event)) (now : Time) {fact : String}
    (value : Option Value) {f : Fact} (find : a.find fact = some f) (how : f.how = .given)
    (quiet : ∀ x ∈ later, ∀ v, x.2 ≠ .told fact v) :
    ∃ since, (play a (events ++ (now, .told fact value) :: later)).2 = (play a events).2 ++ since
      ∧ ∀ id name inputs, .did (.run id name inputs) ∈ since →
          ∀ i ∈ inputs, i.fact = fact → value = some i.value := by
  have go : ∀ (later : List (Time × Event)) (sofar : State × List Entry), Holds a sofar.2 sofar.1 →
      Settled fact value sofar.1 → (∀ x ∈ later, ∀ v, x.2 ≠ .told fact v) →
      ∃ since, (later.foldl (playOne a) sofar).2 = sofar.2 ++ since
        ∧ ∀ id name inputs, .did (.run id name inputs) ∈ since →
            ∀ i ∈ inputs, i.fact = fact → value = some i.value := by
    intro later
    induction later with
    | nil => exact fun sofar _ _ _ => ⟨[], by simp⟩
    | cons x rest ih =>
      intro sofar h l quiet
      obtain ⟨still, hands⟩ := step_last ok (now := x.1) find how (quiet x (by simp)) h l
      obtain ⟨_, _, cs⟩ := step_changes a x.1 x.2 sofar.1
      obtain ⟨since, same, good⟩ := ih (playOne a sofar x)
        (changes_hold ok cs (enter_holds h x.2)) still fun y hy => quiet y (by simp [hy])
      refine ⟨.took x.2 :: (step a x.1 x.2 sofar.1).out.map .did ++ since, ?_, ?_⟩
      · rw [List.foldl_cons, same]; simp [playOne]
      · intro id name inputs mem
        rcases List.mem_append.mp mem with mem | mem
        · exact hands id name inputs (by simpa using mem)
        · exact good id name inputs mem
  have h := holds ok events
  unfold play at h ⊢
  rw [List.foldl_append, List.foldl_cons]
  generalize events.foldl (playOne a) ({}, []) = sofar at h ⊢
  obtain ⟨still, hands⟩ := step_told ok (now := now) (value := value) find how h
  obtain ⟨_, _, cs⟩ := step_changes a now (.told fact value) sofar.1
  obtain ⟨since, same, good⟩ := go later (playOne a sofar (now, .told fact value))
    (changes_hold ok cs (enter_holds h _)) still quiet
  refine ⟨.took (.told fact value) :: (step a now (.told fact value) sofar.1).out.map .did ++ since,
    ?_, ?_⟩
  · rw [same]; simp [playOne]
  · intro id name inputs mem
    rcases List.mem_append.mp mem with mem | mem
    · exact hands id name inputs (by simpa using mem)
    · exact good id name inputs mem

/-! ## 7. It never talks over anyone -/

def Silent (out : List Effect) : Prop := ∀ id text, .say id text ∉ out

/-- Once the person is talking, no change says anything, or ends their turn for them. -/
theorem change_silent {e : Event} {n : Nat} {s t : State} (c : Change a e n s t)
    (h : s.person = true → Silent s.out) :
    (t.person = true → Silent t.out) ∧ (e.ends = false → s.person = true → t.person = true) := by
  have quiet : ∀ x : Effect, (∀ id text, x ≠ .say id text) → s.person = true →
      Silent (s.out ++ [x]) := by
    intro x other p id text mem
    rcases List.mem_append.mp mem with mem | mem
    · exact h p id text mem
    · exact other id text (List.mem_singleton.mp mem).symm
  cases c with
  | other same => rw [same.person, same.out]; exact ⟨h, fun _ p => p⟩
  | signal _ x minor => exact ⟨quiet x (by rintro _ _ rfl; cases minor), fun _ p => p⟩
  | person _ b first last =>
    refine ⟨first, fun more _ => ?_⟩
    cases b with
    | true => rfl
    | false => rw [last rfl] at more; cases more
  | say _ x silent ours id => exact ⟨fun p => (by rw [silent] at p; cases p), fun _ p => p⟩
  | voice _ id text silent => exact ⟨fun p => (by rw [silent] at p; cases p), fun _ p => p⟩
  | launch => exact ⟨quiet _ (by simp), fun _ p => p⟩
  | think => exact ⟨quiet _ (by simp), fun _ p => p⟩
  | _ => exact ⟨h, fun _ p => p⟩

theorem changes_silent {e : Event} {n : Nat} {s t : State} (cs : Changes a e n s t)
    (h : s.person = true → Silent s.out) :
    (t.person = true → Silent t.out) ∧ (e.ends = false → s.person = true → t.person = true) := by
  induction cs with
  | refl => exact ⟨h, fun _ p => p⟩
  | tail _ c ih =>
    have := change_silent c (ih h).1
    exact ⟨this.1, fun more p => this.2 more ((ih h).2 more p)⟩

/-- They are talking, or the conversation is over. -/
def Hush (s : State) : Prop := s.person = true ∨ s.over = true

theorem step_hush {now : Time} {e : Event} {s : State} (more : e.ends = false) (h : Hush s) :
    Hush (step a now e s) ∧ Silent (step a now e s).out := by
  by_cases over : s.over = true
  · obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := e) over
    exact ⟨.inr still, by rw [out]; simp [Silent]⟩
  · have person := h.resolve_right over
    obtain ⟨n, _, cs⟩ := step_changes a now e s
    have := changes_silent cs (by simp [Silent])
    have person := this.2 more person
    exact ⟨.inl person, this.1 person⟩

theorem step_speaking {now : Time} {s : State} :
    Hush (step a now .speaking s) ∧ Silent (step a now .speaking s).out := by
  by_cases over : s.over = true
  · obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := .speaking) over
    exact ⟨.inr still, by rw [out]; simp [Silent]⟩
  · have quiet := changes_silent (step_changes a now .speaking s).choose_spec.2 (by simp [Silent])
    suffices person : (step a now .speaking s).person = true from ⟨.inl person, quiet.1 person⟩
    have start : (absorb a now .speaking (expire a now { s with out := [] })).person = true := rfl
    have silent := (absorb_changes (a := a) (now := now) .speaking
      (expire a now { s with out := [] }) rfl).choose_spec.2
    have first := changes_silent silent (by simp [Silent, expire])
    have next := changes_silent (overdue_changes (a := a) (now := now) (e := .speaking)
      (absorb a now .speaking (expire a now { s with out := [] }))) first.1
    have person := next.2 rfl start
    have silent := next.1
    unfold step
    dsimp only
    rw [ite_eq_right over]
    generalize overdue a now _ = v at person silent ⊢
    split
    · exact person
    · have shelved : Changes a .speaking 0 v (shelve a v) := .same {}
      generalize shelve a v = w at shelved ⊢
      exact (changes_silent (.then_ shelved (.then_ (drive_changes _ _) (rest_changes _))) silent).2
        rfl person

/-- **It never talks over anyone.** From the moment the person starts to speak nothing is said, not
even a filler, until they have finished or pressed a button, whatever else comes in meanwhile. -/
theorem never_talks_over (events later : List (Time × Event)) (now : Time)
    (more : ∀ x ∈ later, x.2.ends = false) :
    ∃ since, (play a (events ++ (now, .speaking) :: later)).2 = (play a events).2 ++ since
      ∧ ∀ id text, .did (.say id text) ∉ since := by
  have go : ∀ (later : List (Time × Event)) (sofar : State × List Entry), Hush sofar.1 →
      (∀ x ∈ later, x.2.ends = false) →
      ∃ since, (later.foldl (playOne a) sofar).2 = sofar.2 ++ since
        ∧ ∀ id text, .did (.say id text) ∉ since := by
    intro later
    induction later with
    | nil => exact fun sofar _ _ => ⟨[], by simp⟩
    | cons x rest ih =>
      intro sofar h more
      obtain ⟨still, silent⟩ := step_hush (a := a) (now := x.1) (more x (by simp)) h
      obtain ⟨since, same, none_⟩ := ih (playOne a sofar x) still fun y hy => more y (by simp [hy])
      refine ⟨.took x.2 :: (step a x.1 x.2 sofar.1).out.map .did ++ since, ?_, ?_⟩
      · rw [List.foldl_cons, same]; simp [playOne]
      · intro id text mem
        rcases List.mem_append.mp mem with mem | mem
        · exact silent id text (by simpa using mem)
        · exact none_ id text mem
  unfold play
  rw [List.foldl_append, List.foldl_cons]
  generalize events.foldl (playOne a) ({}, []) = sofar
  obtain ⟨still, silent⟩ := step_speaking (a := a) (now := now) (s := sofar.1)
  obtain ⟨since, same, none_⟩ := go later (playOne a sofar (now, .speaking)) still more
  refine ⟨.took .speaking :: (step a now .speaking sofar.1).out.map .did ++ since, ?_, ?_⟩
  · rw [same]; simp [playOne]
  · intro id text mem
    rcases List.mem_append.mp mem with mem | mem
    · exact silent id text (by simpa using mem)
    · exact none_ id text mem

end Penny
