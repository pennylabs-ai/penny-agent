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
          a.isConfirm i.fact = true ∨ Quoted a before i.fact i.value := by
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
  | launch _ f r known read find id name new met own real acts looks =>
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
  | reopen => exact easy (Nat.le_refl _) (Nat.le_refl _)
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

/-! ## 6. Nothing outdated is used -/

/-- What is handed over still counts. -/
def UpToDate (a : Agent) (before : List Entry) : Entry → Prop
  | .did (.run _ _ inputs) => ∀ i ∈ inputs, Current a before i.fact i.value
  | _ => True

/-- The notebook has the application's last word. -/
def Heeds (a : Agent) (log : List Entry) (s : State) : Prop :=
  ∀ k ∈ s.known, a.Supplies k.fact → lastTold k.fact log = some k.value

theorem lastTold_snoc (fact : String) (log : List Entry) (x : Entry) :
    lastTold fact (log ++ [x]) = match x with
      | .took (.told name value) => if name == fact then value else lastTold fact log
      | _ => lastTold fact log := by
  unfold lastTold
  rw [List.foldl_append]
  rfl

/-- What goes out does not change what the application has said. -/
theorem lastTold_during (fact : String) (log : List Entry) (e : Event) (s : State) :
    lastTold fact (during log e s) = lastTold fact (log ++ [.took e]) := by
  have quiet : ∀ (out : List Effect) (l : List Entry),
      lastTold fact (l ++ out.map .did) = lastTold fact l := by
    intro out
    induction out with
    | nil => simp
    | cons x rest ih =>
      intro l
      rw [List.map_cons, ← List.singleton_append, ← List.append_assoc, ih, lastTold_snoc]
  unfold during
  rw [← List.singleton_append, ← List.append_assoc]
  exact quiet _ _

/-- As it is in the middle of a step, once the event has been taken in. -/
structure Mid (a : Agent) (log : List Entry) (e : Event) (s : State) : Prop where
  holds : Holds a (during log e s) s
  heeds : Heeds a (log ++ [.took e]) s
  past : Past (UpToDate a) (during log e s)

theorem change_mid (ok : Checked a) {e : Event} {log : List Entry} {n : Nat} {s t : State}
    (c : Change a e n s t) (h : Mid a log e s) : Mid a log e t := by
  have other : ∀ x : Effect, (∀ id name inputs, x ≠ .run id name inputs) → ∀ t : State,
      t.out = s.out ++ [x] → Past (UpToDate a) (during log e t) := by
    intro x plain t out
    unfold during
    rw [out, during_did]
    refine h.past.snoc ?_
    cases x with
    | run id name inputs => exact absurd rfl (plain id name inputs)
    | _ => trivial
  have learned : ∀ k : Known, (a.Supplies k.fact → lastTold k.fact (log ++ [.took e]) = some k.value) →
      Heeds a (log ++ [.took e]) { s with known := learn s.known k } := by
    intro k good x hx
    rcases learn_mem hx with rfl | hx
    · exact good
    · exact h.heeds x hx.1
  have yes : ∀ {q : Question} {k : Known} {turn : Nat} {words text : String} {heard : Event},
      Asked a q.fact q.inputs turn words text heard → k.fact = q.fact → ¬a.Supplies k.fact := by
    rintro q k turn words text heard ⟨g, line, button, find, how, _⟩ same ⟨f, find', given⟩
    rw [same, find] at find'; cases find'
    rw [how] at given; cases given
  refine ⟨change_holds ok h.holds c, ?_, ?_⟩
  · cases c with
    | other same => unfold Heeds; rw [same.known]; exact h.heeds
    | launch _ g r known read find id name new met own real acts looks =>
      intro k hk
      cases act : g.acts with
      | true =>
        obtain ⟨_, _, rfl, _⟩ := acts act
        exact h.heeds k (forget_mem hk).1
      | false => rw [looks act] at hk; exact h.heeds k hk
    | learn _ k origin =>
      refine learned k fun ⟨f, find, given⟩ => ?_
      cases origin with
      | noted g mem name opens =>
        have : a.find k.fact = some g := by rw [name]; exact ok.unique mem
        rw [find] at this; cases this
        simp [Fact.open, given] at opens
      | found r mem name first event real g how work =>
        rw [find] at how; cases how
        simp [Fact.work, given] at work
      | told t mem saying line first event g words found how =>
        rw [find] at found; cases found
        rw [given] at how; cases how
      | given g found how event => rw [event, lastTold_snoc]; simp
    | forget _ keep => exact fun k hk => h.heeds k (List.mem_filter.mp hk).1
    | retire _ facts =>
      intro k hk supplied
      obtain ⟨x, hx, fact, value, _⟩ := retire_mem hk
      rw [← fact] at supplied ⊢
      rw [← value]; exact h.heeds x hx supplied
    | pressed _ q k question event fact inputs trust soft =>
      obtain ⟨words, heard, put, _⟩ := h.holds.question q question
      exact learned k fun supplied => absurd supplied (yes put fact)
    | agreed _ x q k thought question yes_ sure fact inputs trust soft =>
      obtain ⟨_, words, heard, prompt, parts, put, _⟩ := h.holds.thought x q thought question
      exact learned k fun supplied => absurd supplied (yes put fact)
    | _ => exact h.heeds
  · cases c with
    | other same => unfold during; rw [same.out]; exact h.past
    | signal _ x minor => exact other x (by rintro _ _ _ rfl; cases minor) _ rfl
    | say => exact other _ (by simp) _ rfl
    | voice => exact other _ (by simp) _ rfl
    | think => exact other _ (by simp) _ rfl
    | launch _ g r known read find id name new met own real acts looks =>
      unfold during
      dsimp only
      rw [during_did]
      refine h.past.snoc fun i hi => ?_
      obtain ⟨k, here, value, _⟩ := real i hi
      rw [← (look_mem here).2, ← value]
      refine look_current (fun x hx => ?_) (fun x hx firm => ?_) (fun x hx supplied => ?_) here
      · rcases own x hx with ⟨y, hy, fact, value, _, inputs, _⟩ | supposed
        · rw [← fact, ← value, ← inputs]; exact (h.holds.known y hy).source
        · exact supposed_source ok h.holds supposed
      · rcases own x hx with ⟨y, hy, fact, _, _, inputs, soft⟩ | supposed
        · rw [← fact]; exact (h.holds.known y hy).firm (soft.trans firm)
        · rw [supposed.soft] at firm; cases firm
      · rw [lastTold_during]
        rcases own x hx with ⟨y, hy, fact, value, _⟩ | supposed
        · rw [← fact, ← value]; exact h.heeds y hy (fact ▸ supplied)
        · obtain ⟨f, find, given⟩ := supplied
          obtain ⟨g', mem, name, opens, _⟩ := supposed.offered
          have : a.find x.fact = some g' := by rw [name]; exact ok.unique mem
          rw [find] at this; cases this
          simp [Fact.open, given] at opens
    | _ => exact h.past

theorem changes_mid (ok : Checked a) {e : Event} {log : List Entry} {n : Nat} {s t : State}
    (cs : Changes a e n s t) (h : Mid a log e s) : Mid a log e t := by
  induction cs with
  | refl => exact h
  | tail _ c ih => exact change_mid ok c (ih h)

theorem changes_hold (ok : Checked a) {e : Event} {log : List Entry} {n : Nat} {s t : State}
    (cs : Changes a e n s t) (h : Holds a (during log e s) s) : Holds a (during log e t) t := by
  induction cs with
  | refl => exact h
  | tail _ c ih => exact change_holds ok (ih h) c

theorem enter_holds {log : List Entry} {s : State} (h : Holds a log s) (e : Event) :
    Holds a (during log e { s with out := [] }) { s with out := [] } := by
  rw [during_first rfl]
  exact (h.did (.took e) (by simp)).outs []

/-- As it is between two steps. After the end nothing more is handed out. -/
structure Between (a : Agent) (log : List Entry) (s : State) : Prop where
  holds : Holds a log s
  heeds : s.over = true ∨ Heeds a log s
  past : Past (UpToDate a) log

/-- What the application supplies is written down as it is, whatever else comes of it. -/
theorem onTold_known {now : Time} {fact : String} {f : Fact} (find : a.find fact = some f)
    (how : f.how = .given) (v : Value) (s : State) :
    (onTold a now fact (some v) s).known
        = learn s.known { fact := f.name, value := v, trust := .verified, since := now }
      ∧ (onTold a now fact (some v) s).out = s.out := by
  unfold onTold
  rw [find]
  dsimp only
  rw [how]
  dsimp only
  exact ⟨(onMoved_same f _ s _).known, (onMoved_same f _ s _).out⟩

theorem step_between (ok : Checked a) {now : Time} {e : Event} {log : List Entry} {s : State}
    (h : Between a log s) : Between a (during log e (step a now e s)) (step a now e s) := by
  have held : Holds a (during log e (step a now e s)) (step a now e s) := by
    obtain ⟨_, _, cs⟩ := step_changes a now e s
    exact changes_hold ok cs (enter_holds h.holds e)
  have past : Past (UpToDate a) (log ++ [.took e]) := h.past.snoc trivial
  by_cases over : s.over = true
  · obtain ⟨still, out⟩ := step_over (a := a) (now := now) (e := e) over
    exact ⟨held, .inl still, by rw [during_first out]; exact past⟩
  suffices mid : Mid a log e (step a now e s) by
    refine ⟨held, .inr fun k hk supplied => ?_, mid.past⟩
    rw [lastTold_during]; exact mid.heeds k hk supplied
  have heeds := h.heeds.resolve_left over
  let u := absorb a now e (expire a now { s with out := [] })
  -- What comes after the event has been taken in.
  have later : ∃ n, Changes a e n u (step a now e s) := by
    unfold step
    dsimp only
    rw [ite_eq_right over]
    split
    · exact ⟨0, overdue_changes _⟩
    · exact ⟨0, .then_ (overdue_changes _) (.then_ (giveUp_changes _) (.then_ (drive_changes _ _)
        (rest_changes _)))⟩
  obtain ⟨_, took⟩ := absorb_changes (a := a) (now := now) e (expire a now { s with out := [] }) rfl
  have ready : Holds a (during log e (expire a now { s with out := [] }))
      (expire a now { s with out := [] }) := changes_hold ok (.one (.forget _ _)) (enter_holds h.holds e)
  obtain ⟨n, later⟩ := later
  by_cases news : ∃ fact value, e = .told fact value ∧ a.Supplies fact
  · -- The value that was there before is gone at once.
    obtain ⟨fact, value, rfl, f, find, how⟩ := news
    have name := (Agent.find_mem find).2
    refine changes_mid ok later ⟨changes_hold ok took.2 ready, ?_, ?_⟩
    · intro k hk supplied
      rw [lastTold_snoc]
      dsimp only
      have old : ∀ x ∈ (expire a now { s with out := [] }).known, x.fact = k.fact → x.value = k.value →
          lastTold k.fact log = some k.value := by
        intro x hx fact value
        rw [← fact, ← value]
        exact heeds x (List.mem_filter.mp hx).1 (by rw [fact]; exact supplied)
      dsimp only [u] at hk
      unfold absorb at hk
      dsimp only at hk
      cases value with
      | some v =>
        rw [(onTold_known find how v _).1] at hk
        rcases learn_mem hk with rfl | hk
        · simp [name]
        · rw [ite_eq_right (by simpa [name] using Ne.symm hk.2)]
          exact old k hk.1 rfl rfl
      | none =>
        unfold onTold at hk
        rw [find] at hk
        dsimp only at hk
        rw [how] at hk
        dsimp only at hk
        rw [(onMoved_same f _ _ _).known] at hk
        have other := (forget_mem hk).2
        rw [ite_eq_right (by rw [name] at other; simpa using Ne.symm (by simpa using other))]
        exact old k (forget_mem hk).1 rfl rfl
    · have out : u.out = [] := by
        dsimp only [u]
        unfold absorb
        dsimp only
        cases value with
        | some v => rw [(onTold_known find how v _).2]; rfl
        | none => unfold onTold; rw [find]; dsimp only; rw [how]; exact (onMoved_same f _ _ _).out
      rw [during_first out]; exact past
  · refine changes_mid ok (.trans took.2 later) ⟨ready, fun k hk supplied => ?_, ?_⟩
    · rw [lastTold_snoc]
      have old := heeds k (List.mem_filter.mp hk).1 supplied
      split
      · rename_i name value event
        cases event
        rw [ite_eq_right]
        · exact old
        · intro same
          refine news ⟨name, value, rfl, ?_⟩
          rw [eq_of_beq same]; exact supplied
      · exact old
    · rw [during_first rfl]; exact past

theorem between (ok : Checked a) (events : List (Time × Event)) :
    Between a (play a events).2 (play a events).1 := by
  have go : ∀ (events : List (Time × Event)) (sofar : State × List Entry),
      Between a sofar.2 sofar.1 →
      Between a (events.foldl (playOne a) sofar).2 (events.foldl (playOne a) sofar).1 := by
    intro events
    induction events with
    | nil => exact fun _ h => h
    | cons x rest ih => exact fun sofar h => ih _ (step_between ok h)
  exact go events ({}, []) ⟨holds ok [], .inr (by simp [Heeds]), .nil⟩

/-- **Nothing outdated is used.** Whatever application code is handed still counts at that moment: the
application has not said otherwise about it, nor about anything that it was made from, and what was
looked up or noted for other values is not used for these. -/
theorem up_to_date (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs) :
    ∀ i ∈ inputs, Current a before i.fact i.value := by
  obtain ⟨id, h⟩ := h
  exact (between ok events).past _ _ h

/-- **The application has the last word.** Of what it supplies, application code is handed just what it
said last, and nothing at all once it has taken that back. Nothing that the person or the model says
can bring back what was there before. -/
theorem last_word (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs) {i : Input}
    (hi : i ∈ inputs) (supplied : a.Supplies i.fact) : lastTold i.fact before = some i.value := by
  cases up_to_date ok h i hi with
  | intro inputs source last now same still => exact last supplied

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
    · have shelved : Changes a .speaking 0 v (giveUp a v) := giveUp_changes v
      generalize giveUp a v = w at shelved ⊢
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
