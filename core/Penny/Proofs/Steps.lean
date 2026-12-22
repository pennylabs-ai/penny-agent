import Penny.Proofs.Changes

/-!
# A step is a series of changes

One lemma for each function of `Step.lean`, in the same order.
-/

namespace Penny

variable {a : Agent} {now : Time} {e : Event}

theorem Agent.find_mem {name : String} {f : Fact} (h : a.find name = some f) :
    f ∈ a.facts ∧ f.name = name :=
  ⟨List.mem_of_find?_eq_some h, by simpa using List.find?_some h⟩

/-! ## Talking -/

theorem utter_changes (t : Turn) (s : State)
    (exact : ∀ name, t.line = some name → ∃ f line, a.find name = some f
      ∧ f.spoken = some line ∧ t.text = fill line t.inputs ∧ t.core = fill (gist line) t.inputs) :
    Changes a e 0 s (utter t s) := by
  unfold utter
  split
  · exact .refl s
  · rename_i h
    have silent : s.person = false := by
      cases p : s.person <;> simp_all
    refine .then_ (.one (.say s { t with id := s.nextId, who := .agent, hearing := .saying }
      silent rfl rfl exact)) ?_
    refine .then_ (.one (.signal _ (.close s.nextId) rfl)) ?_
    refine .then_ (.one (.unask _)) ?_
    refine .then_ (.one (.number _ (s.nextId + 1) (Nat.le_succ _))) ?_
    simp only [List.append_assoc, List.cons_append, List.nil_append]
    exact .same {}

theorem speak_changes (text : String) (s : State) : Changes a e 0 s (utter { text := text } s) :=
  utter_changes _ s (by simp)

theorem voice_same (id : Nat) (text : String) (s : State) : (voice id text s).thought = s.thought := by
  unfold voice; split <;> rfl

theorem voice_changes (id : Nat) (text : String) (s : State) :
    Changes a e 0 s (voice id text s) := by
  unfold voice
  split
  · exact .refl s
  · rename_i h
    have silent : s.person = false := by
      cases p : s.person <;> simp_all
    dsimp only
    generalize ((s.talk.find? fun t => t.isOf id).map fun t => t.text).getD "" = before
    refine .then_ (.one (.voice s id text silent)) (.then_ (.one (.unask _))
      (.then_ (.one (.talk _ ((s.talk.filter fun t => !t.isOf id)
        ++ [{ id := id, text := before ++ text, hearing := .saying, own := true }]) ?_ ?_)) (.same {})))
    · intro t ht _
      rcases List.mem_append.mp ht with ht | ht
      · exact .inr (List.mem_filter.mp ht).1
      · exact .inl (by rw [List.mem_singleton.mp ht])
    · intro t ht who
      rcases List.mem_append.mp ht with ht | ht
      · exact .inl (List.mem_filter.mp ht).1
      · rw [List.mem_singleton.mp ht] at who; cases who

theorem abandon_changes (s : State) : Changes a e 0 s (abandon s) := by
  unfold abandon
  split
  · exact .refl s
  · exact .then_ (.one (.unthink s)) (.then_ (.one (.signal _ (.forget _) rfl)) (.same {}))

theorem reopen_changes (s : State) : Changes a e 0 s (reopen s) := by
  unfold reopen
  split
  · exact .refl s
  · rename_i q open_
    obtain ⟨t, thought, question⟩ := Option.bind_eq_some_iff.mp open_
    exact .one (.reopen s t q thought question)

/-- Only the question is another one. -/
theorem reopen_same (s : State) : reopen s = { s with question := (reopen s).question } := by
  unfold reopen; split <;> rfl

theorem dropThought_changes (s : State) : Changes a e 0 s (dropThought s) := by
  unfold dropThought
  dsimp only
  refine .then_ (reopen_changes s) (.then_ (abandon_changes _) ?_)
  split
  · exact .same {}
  · exact .refl _

theorem handOff_changes (reason : String) (s : State) : Changes a e 0 s (handOff reason s) :=
  .then_ (abandon_changes s) (.then_ (.one (.signal _ (.handoff reason) rfl)) (.same {}))

theorem refuse_changes (why : String) (s : State) : Changes a e 0 s (refuse why s) :=
  .same {}

/-! ## Taking notes -/

/-- Failures may change in ways that do not touch what they are about. -/
theorem failures_changes (s : State) (change : Failure → Failure)
    (same : ∀ x, (change x).id = x.id ∧ (change x).fact = x.fact ∧ (change x).broke = x.broke) :
    Changes a e 0 s { s with failures := s.failures.map change } := by
  refine .one (.runs s s.runs _ (fun r h => ⟨r, h, rfl, rfl, rfl⟩) ?_ ?_ ?_)
  · intro x h
    obtain ⟨y, hy, rfl⟩ := List.mem_map.mp h
    exact .inl ⟨y, hy, (same y).1.symm, (same y).2.1.symm⟩
  · exact fun r h ha hl _ => .inl ⟨r, h, rfl, rfl, ha, hl⟩
  · exact fun x h broke => .inl ⟨_, List.mem_map.mpr ⟨x, h, rfl⟩, (same x).1, by
      rw [(same x).2.2]; exact broke⟩

theorem insist_changes (fact : String) (s : State) : Changes a e 0 s (insist fact s) :=
  failures_changes s _ fun x => by split <;> exact ⟨rfl, rfl, rfl⟩

theorem retry_changes (want : String) (s : State) : Changes a e 0 s (retry a want s) :=
  failures_changes s _ fun x => by split <;> exact ⟨rfl, rfl, rfl⟩

/-- If it was picked, it is one of the choices. -/
def Offered (f : Fact) (value : Value) (s : State) : Prop :=
  ∀ list, f.how = .pick list → ∃ x ∈ s.known, x.fact = list ∧ ∃ item ∈ x.value.items, value = item.value

theorem supplant_changes (f : Fact) (text : String) (s : State) :
    Changes a e 0 s (supplant f text s) := by
  unfold supplant
  split
  · exact .one (.retire s _)
  · exact .refl s

theorem supplant_same (f : Fact) (text : String) (s : State) :
    (supplant f text s).thought = s.thought ∧ (supplant f text s).talk = s.talk := by
  unfold supplant; split <;> exact ⟨rfl, rfl⟩

/-- Nothing new is known then. -/
theorem supplant_known (f : Fact) (text : String) (s : State) :
    ∀ k ∈ (supplant f text s).known, Stands s k := by
  intro k hk
  unfold supplant at hk
  split at hk
  · exact retire_mem hk
  · exact ⟨k, hk, rfl, rfl, rfl, rfl, rfl⟩

theorem keep_changes (f : Fact) (mem : f ∈ a.facts) (opens : f.open = true) (value : Value)
    (trust : Trust) (low : trust ≠ .verified) (fresh : Bool) (s : State)
    (noting : Noting a s f.name value trust) (offered : Offered f value s) : Changes a e 0 s (keep now f value trust fresh s) := by
  unfold keep
  dsimp only
  split
  · split
    · exact insist_changes _ s
    · exact .refl s
  · split
    · exact refuse_changes _ s
    · split
      · rename_i ready
        have learned := Changes.one (e := e) (Change.learn s
          { fact := f.name, value := value, trust := trust, inputs := f.gather s.known, since := now
            turn := s.nextId }
          (.noted f mem rfl opens low noting (gather_met ready) rfl offered))
        split
        · exact .then_ learned (.same {})
        · exact learned
      · refine .then_ ?_ (refuse_changes _ _)
        split
        · exact supplant_changes f _ s
        · exact .refl s

/-- This note is among those that the model has just handed in. -/
def Taking (s : State) (n : Note) : Prop :=
  ∃ t notes, s.thought = some t ∧ t.notes = some notes ∧ n ∈ notes.all

/-- Their words are there, whether they are the latest or older ones that will do. -/
theorem quoted_some {s : State} {old : Bool} {quote : String} {from_ : Nat}
    (h : (quoted s.talk from_ quote || old && quoted s.talk 0 quote) = true) :
    ∃ first, quoted s.talk first quote = true := by
  rcases Bool.or_eq_true _ _ |>.mp h with h | h
  · exact ⟨_, h⟩
  · exact ⟨_, (Bool.and_eq_true _ _ |>.mp h).2⟩

theorem Taking.noting {s : State} {n : Note} (h : Taking s n) {fact : String} {value : Value}
    (means : Means a fact value n) {trust : Trust}
    (said : trust = .heard → ∃ first, quoted s.talk first n.quote = true) :
    Noting a s fact value trust := by
  obtain ⟨t, notes, thought, handed, mem⟩ := h
  exact ⟨t, notes, n, thought, handed, mem, means, said⟩

theorem keepSaid_changes (f : Fact) (mem : f ∈ a.facts) (opens : f.open = true) (value : Value)
    (n : Note) (old : Bool) (s : State) (taking : Taking s n) (means : Means a f.name value n)
    (offered : Offered f value s) :
    Changes a e 0 s (keepSaid now f value n.quote old s) := by
  unfold keepSaid
  dsimp only
  split
  · rename_i said
    exact keep_changes f mem opens _ _ (by simp) _ s
      (taking.noting means fun _ => quoted_some said) offered
  · split
    · exact .refl s
    · repeat' split
      all_goals exact refuse_changes _ s

theorem takeNote_changes (f : Fact) (mem : f ∈ a.facts) (n : Note) (s : State) (taking : Taking s n)
    (name : n.fact = f.name) : Changes a e 0 s (takeNote now f n s) := by
  unfold takeNote
  split
  · rename_i how
    exact keep_changes f mem (by simp [Fact.open, how]) _ _ (by simp) _ s
      (taking.noting (value := { n.value with items := [] }) (trust := .assumed) ⟨name, rfl, .inl rfl⟩
        (by simp)) (by simp [Offered, how])
  · rename_i how
    exact keepSaid_changes f mem (by simp [Fact.open, how]) _ _ _ s taking ⟨name, rfl, .inl rfl⟩
      (by simp [Offered, how])
  · rename_i list how
    split
    · dsimp only
      split
      · exact supplant_changes f _ s
      · exact .refl s
    · rename_i k found
      split
      · exact refuse_changes _ s
      · rename_i item chosen
        have text : item.text = n.value.text := by simpa using List.find?_some chosen
        refine keepSaid_changes f mem (by simp [Fact.open, how]) _ _ _ s taking
          ⟨name, text, .inr ⟨f, mem, rfl, list, how⟩⟩ fun l h => ?_
        have : list = l := by rw [how] at h; cases h; rfl
        subst this
        exact ⟨k, (look_mem found).1, (look_mem found).2, item, List.mem_of_find?_eq_some chosen, rfl⟩
  · exact refuse_changes _ s

/-- Taking a note says nothing and ends no thought. -/
theorem takeNote_same (f : Fact) (n : Note) (s : State) :
    (takeNote now f n s).thought = s.thought ∧ (takeNote now f n s).talk = s.talk := by
  unfold takeNote keepSaid keep insist refuse supplant reconsider
  dsimp only
  repeat' split
  all_goals exact ⟨rfl, rfl⟩

/-- One step after another, all of them while the model's notes `t` are being taken. -/
theorem foldl_changes {α : Type} (step : State → α → State) (all : List α) {t : Option Thought}
    (each : ∀ x ∈ all, ∀ s : State, s.thought = t →
      Changes a e 0 s (step s x) ∧ (step s x).thought = t) :
    ∀ s : State, s.thought = t →
      Changes a e 0 s (all.foldl step s) ∧ (all.foldl step s).thought = t := by
  induction all with
  | nil => exact fun s same => ⟨.refl s, same⟩
  | cons x rest ih =>
    intro s same
    obtain ⟨first, same⟩ := each x (by simp) s same
    obtain ⟨more, same⟩ := ih (fun y hy => each y (by simp [hy])) _ same
    exact ⟨.then_ first more, same⟩

theorem takeAll_changes (notes : List Note) (s : State) (taking : ∀ n ∈ notes, Taking s n) :
    Changes a e 0 s (takeAll a now notes s) ∧ (takeAll a now notes s).thought = s.thought := by
  refine foldl_changes _ _ (fun f mem v same => ?_) s rfl
  split
  · rename_i n found
    refine ⟨takeNote_changes f mem n v ?_ (by simpa using List.find?_some found),
      (takeNote_same f n v).1.trans same⟩
    obtain ⟨t, all, thought, rest⟩ := taking n (List.mem_of_find?_eq_some found)
    exact ⟨t, all, same.trans thought, rest⟩
  · exact ⟨.refl v, same⟩

/-! ## Starting work -/

/-- No earlier start of this work is still open. -/
def Clear (f : Fact) (s : State) : Prop :=
  f.acts = true → (∀ r ∈ s.runs, r.fact = f.name → r.aside = true ∨ r.late = true)
    ∧ ∀ x ∈ s.failures, x.fact = f.name → x.broke = false

/-- Notes bring in nothing but what is supposed. -/
theorem takeAll_known (notes : List Note) (s u : State) (known : u.known = s.known)
    (talk : u.talk = s.talk) (taking : ∀ n ∈ notes, Taking s n) :
    ∀ k ∈ (takeAll a now notes u).known, Stands s k ∨ Supposed a s k := by
  let Fine (t : State) : Prop := (∀ k ∈ t.known, Stands s k ∨ Supposed a s k) ∧ t.talk = s.talk
  have less : ∀ (f : Fact) (text : String) (t : State), Fine t → Fine (supplant f text t) := by
    refine fun f text t fine => ⟨fun k hk => ?_, (supplant_same f text t).2.trans fine.2⟩
    obtain ⟨x, hx, fact, value, trust, inputs, firm⟩ := supplant_known f text t k hk
    rcases fine.1 x hx with ⟨y, hy, fact', value', trust', inputs', firm'⟩ | h
    · exact .inl ⟨y, hy, fact'.trans fact, value'.trans value, trust'.trans trust,
        inputs'.trans inputs, firm'.trans firm⟩
    · refine .inr ⟨trust ▸ h.low, ?_, value ▸ h.plain, firm ▸ h.soft, ?_⟩
      · rw [← fact, ← value, ← trust]; exact h.noting
      · rw [← fact, ← value, ← inputs]; exact h.offered
  have kept : ∀ (f : Fact) (value : Value) (trust : Trust) (fresh : Bool) (t : State), f ∈ a.facts →
      f.open = true → trust ≠ .verified → Noting a s f.name value trust → value.items = [] →
      (∀ list, f.how = .pick list →
        ∃ x ∈ s.known, x.fact = list ∧ ∃ item ∈ x.value.items, value = item.value) →
      Fine t → Fine (keep now f value trust fresh t) := by
    intro f value trust fresh t mem opens low noting plain offered fine
    unfold keep
    dsimp only
    split
    · split <;> exact fine
    · split
      · exact fine
      · split
        · rename_i ready
          have learned : Fine { t with
              known := learn t.known
                { fact := f.name, value := value, trust := trust, inputs := f.gather t.known,
                  since := now, turn := t.nextId } } := by
            refine ⟨fun k hk => ?_, fine.2⟩
            rcases learn_mem hk with rfl | hk
            · exact .inr ⟨low, noting, plain, rfl, f, mem, rfl, opens, gather_met ready, offered⟩
            · exact fine.1 k hk.1
          split <;> exact learned
        · split
          · exact less f _ t fine
          · exact fine
  have said : ∀ (f : Fact) (value : Value) (n : Note) (old : Bool) (t : State), f ∈ a.facts →
      f.open = true → n ∈ notes → Means a f.name value n → value.items = [] →
      (∀ list, f.how = .pick list →
        ∃ x ∈ s.known, x.fact = list ∧ ∃ item ∈ x.value.items, value = item.value) →
      Fine t → Fine (keepSaid now f value n.quote old t) := by
    intro f value n old t mem opens hn means plain offered fine
    unfold keepSaid
    dsimp only
    split
    · rename_i words
      refine kept _ _ _ _ t mem opens (by simp) ?_ plain offered fine
      exact (taking n hn).noting means fun _ => by rw [← fine.2]; exact quoted_some words
    · repeat' split
      all_goals exact fine
  have noted : ∀ (f : Fact) (n : Note) (t : State), f ∈ a.facts → n ∈ notes → n.fact = f.name →
      Fine t → Fine (takeNote now f n t) := by
    intro f n t mem hn name fine
    unfold takeNote
    split
    · rename_i how
      exact kept _ _ _ _ t mem (by simp [Fact.open, how]) (by simp)
        ((taking n hn).noting (value := { n.value with items := [] }) (trust := .assumed)
          ⟨name, rfl, .inl rfl⟩ (by simp)) rfl (by simp [how]) fine
    · rename_i how
      exact said _ _ _ _ t mem (by simp [Fact.open, how]) hn ⟨name, rfl, .inl rfl⟩ rfl (by simp [how])
        fine
    · rename_i list how
      split
      · dsimp only
        split
        · exact less f _ t fine
        · exact fine
      · rename_i x found
        split
        · exact fine
        · rename_i item chosen
          have text : item.text = n.value.text := by simpa using List.find?_some chosen
          refine said _ _ _ _ t mem (by simp [Fact.open, how]) hn
            ⟨name, text, .inr ⟨f, mem, rfl, list, how⟩⟩ rfl (fun l h => ?_) fine
          have : list = l := by rw [how] at h; cases h; rfl
          subst this
          have choice := List.mem_of_find?_eq_some chosen
          rcases fine.1 x (look_mem found).1 with ⟨y, real, fact, value, _⟩ | supposed
          · exact ⟨y, real, fact.trans (look_mem found).2, item, value ▸ choice, rfl⟩
          · rw [supposed.plain] at choice; cases choice
    · exact fine
  have one : ∀ (f : Fact) (t : State), f ∈ a.facts → Fine t →
      Fine (match notes.find? fun n => n.fact == f.name with
        | some n => takeNote now f n t
        | none => t) := by
    intro f t mem fine
    split
    · rename_i n found
      exact noted f n t mem (List.mem_of_find?_eq_some found) (by simpa using List.find?_some found)
        fine
    · exact fine
  have all : ∀ (facts : List Fact) (t : State), (∀ f ∈ facts, f ∈ a.facts) → Fine t →
      Fine (facts.foldl (fun s f =>
        match notes.find? fun n => n.fact == f.name with
        | some n => takeNote now f n s
        | none => s) t) := by
    intro facts
    induction facts with
    | nil => exact fun _ _ fine => fine
    | cons f rest ih =>
      intro t mem fine
      exact ih _ (fun g hg => mem g (by simp [hg])) (one f t (mem f (by simp)) fine)
  exact (all a.facts u (fun _ h => h)
    ⟨fun k hk => .inl ⟨k, known ▸ hk, rfl, rfl, rfl, rfl, rfl⟩, talk⟩).1

theorem launch_changes (f : Fact) (found : a.find f.name = some f) (known : List Known)
    (aside : Bool) (s : State) (real : known = s.known ∨ f.acts = false)
    (own : ∀ k ∈ known, Stands s k ∨ Supposed a s k) (sure : aside = true → f.acts = false) (clear : Clear f s) :
    Changes a e 0 s (launch a now f known aside s) := by
  unfold launch
  dsimp only
  split
  · exact .refl s
  · rename_i met
    refine .then_ (.one (.launch s f
      { id := s.nextId, fact := f.name, inputs := agreed a known (f.gather known)
        roots := rootsOf a known a.depth (agreed a known (f.gather known)), since := now
        aside := aside } _ known found rfl rfl rfl (by simpa using met) own ?_ ?_ ?_)) (.same {})
    · intro i hi
      obtain ⟨k, _, here, _, value, trust⟩ := mem_gather (agreed_sub hi)
      exact ⟨k, here, value, trust⟩
    · intro acts
      rcases real with rfl | looks
      · refine ⟨?_, rfl, by simp [acts], clear acts⟩
        cases aside with
        | false => rfl
        | true => simp [sure rfl] at acts
      · simp [looks] at acts
    · intro looks
      simp [looks]

theorem announced_changes (id : Nat) (s : State) :
    Changes a e 0 s
      { s with runs := s.runs.map fun x => if x.id == id then { x with told := true } else x } := by
  refine .one (.runs s _ s.failures ?_ (fun x h => .inl ⟨x, h, rfl, rfl⟩) ?_
    (fun x h broke => .inl ⟨x, h, rfl, broke⟩))
  · intro x h
    obtain ⟨y, hy, rfl⟩ := List.mem_map.mp h
    refine ⟨y, hy, ?_⟩
    split <;> exact ⟨rfl, rfl, rfl⟩
  · intro x h ha hl _
    refine .inl ⟨_, List.mem_map.mpr ⟨x, h, rfl⟩, ?_⟩
    split <;> exact ⟨rfl, rfl, ha, hl⟩

theorem tellWait_changes (r : Run) (s : State) : Changes a e 0 s (tellWait a r s) := by
  unfold tellWait
  split
  · exact .refl s
  · exact .then_ (speak_changes _ s) (announced_changes r.id _)

theorem start_changes (f : Fact) (found : a.find f.name = some f) (s : State) (clear : Clear f s) :
    Changes a e 0 s (start a now f s) := by
  unfold start
  dsimp only
  refine .then_ (launch_changes (now := now) f found s.known false s (.inl rfl) 
    (fun k h => .inl ⟨k, h, rfl, rfl, rfl, rfl, rfl⟩) (by simp) clear) ?_
  split
  · split
    · exact tellWait_changes _ _
    · exact .refl _
  · exact .refl _

theorem launch_same (f : Fact) (known : List Known) (aside : Bool) (s : State) :
    (launch a now f known aside s).thought = s.thought := by
  unfold launch
  dsimp only
  split <;> rfl

theorem suppose_same (x : Suppose) (s : State) : (suppose a now s x).thought = s.thought := by
  unfold suppose refuse
  dsimp only
  repeat' split
  all_goals first | rfl | exact launch_same ..

theorem suppose_changes (x : Suppose) (s : State) (taking : ∀ n ∈ x.given, Taking s n) :
    Changes a e 0 s (suppose a now s x) := by
  unfold suppose
  split
  · exact refuse_changes _ s
  · rename_i f found
    have found : a.find f.name = some f := by rw [(Agent.find_mem found).2]; exact found
    split
    · exact refuse_changes _ s
    · rename_i w work
      split
      · exact refuse_changes _ s
      · rename_i plain
        have looks : f.acts = false := by
          unfold Fact.work at work
          unfold Fact.acts
          split at work
          · cases work
            cases act : w.act <;> simp_all
          · cases work
        split
        · exact refuse_changes _ s
        · dsimp only
          split
          · exact .same {}
          · split
            · exact .refl s
            · split
              · exact launch_changes f found _ true s (.inr looks)
                  (takeAll_known _ s _ rfl rfl taking)
                  (fun _ => looks) fun acts => by simp [looks] at acts
              · exact refuse_changes _ s

/-! ## Moves that need no model -/

theorem unfit_not_start (f : Fact) (v : Value) (n : String) : f.unfit v ≠ .start n := by
  unfold Fact.unfit
  split <;> simp

theorem blocked_not_start {f : Fact} {w : Work} {s : State} {n : String} :
    Todo.start n ∉ blocked a f w s := by
  unfold blocked
  dsimp only
  repeat' split
  all_goals simp

theorem todoLine_not_start {f : Fact} {s : State} {n : String} :
    Todo.start n ∉ todoLine a f s := by
  unfold todoLine
  repeat' split
  all_goals simp

theorem mem_bestWay {name n : String} {ways : List (List Todo)}
    (h : Todo.start n ∈ bestWay name ways) : ∃ way ∈ ways, Todo.start n ∈ way := by
  unfold bestWay at h
  split at h
  · rename_i way found
    exact ⟨way, List.mem_of_find?_eq_some found, h⟩
  · split at h
    · rename_i way found
      exact ⟨way, List.mem_of_find?_eq_some found, h⟩
    · cases ways with
      | nil => simp at h
      | cons way rest => exact ⟨way, by simp, by simpa using h⟩

theorem settledWork_not_start {f : Fact} {s : State} {n : String} :
    Todo.start n ∉ settledWork a f s := by
  unfold settledWork
  split
  · split
    · simp
    · exact blocked_not_start
  · simp

theorem finalStep_start {f : Fact} {s : State} {n : String} (h : Todo.start n ∈ finalStep a f s) :
    n = f.name := by
  unfold finalStep at h
  split at h
  case h_5 => exact absurd h todoLine_not_start
  case h_6 => exact absurd h todoLine_not_start
  all_goals simp_all

theorem settledWork_clear {f : Fact} {s : State} (h : settledWork a f s = []) : Clear f s := by
  intro acts
  unfold settledWork at h
  split at h
  · rename_i w how
    have act : w.act = true := by simpa [Fact.acts, how] using acts
    split at h
    · simp at h
    rename_i idle
    have idle : running f s = false := by simpa using idle
    constructor
    · intro r hr hn
      have := List.any_eq_false.mp idle r hr
      cases ha : r.aside <;> cases hl : r.late <;> simp_all
    · intro x hx hn
      unfold blocked at h
      dsimp only at h
      split at h
      · simp at h
      rename_i none
      cases b : x.broke with
      | false => rfl
      | true =>
        refine absurd ?_ none
        simp only [act, Bool.true_and]
        exact List.any_eq_true.mpr ⟨x, List.mem_filter.mpr ⟨hx, by simp [hn]⟩, b⟩
  · rename_i how
    unfold Fact.acts at acts
    split at acts
    · rename_i eq
      exact absurd eq (how _)
    · cases acts

/-- Work is only planned when no earlier start of it is still open. -/
theorem todo_clear {s : State} {fuel : Nat} : ∀ {name n : String},
    Todo.start n ∈ todo a s fuel name → ∃ f, a.find n = some f ∧ Clear f s := by
  induction fuel with
  | zero => intro name n h; simp [todo] at h
  | succ fuel ih =>
    intro name n h
    unfold todo at h
    split at h
    · simp at h
    rename_i f found
    split at h
    · simp at h
    dsimp only at h
    split at h
    · exact absurd h settledWork_not_start
    rename_i go
    split at h
    · obtain ⟨group, _, h⟩ := List.mem_flatMap.mp h
      split at h
      · simp at h
      obtain ⟨way, hw, h⟩ := mem_bestWay h
      obtain ⟨_, _, rfl⟩ := List.mem_map.mp hw
      obtain ⟨m, _, h⟩ := List.mem_flatMap.mp h
      split at h
      · simp at h
      split at h
      · exact absurd (List.mem_singleton.mp h).symm (unfit_not_start _ _ _)
      · exact ih h
    · have same := finalStep_start h
      subst same
      exact ⟨f, by rw [(Agent.find_mem found).2]; exact found,
        settledWork_clear (by simpa using go)⟩

/-- Keeping each thing once adds nothing. -/
theorem mem_once {all : List Todo} {t : Todo} : ∀ {sofar : List Todo},
    t ∈ all.foldl (fun all t => if all.any fun x => x == t then all else all ++ [t]) sofar →
    t ∈ sofar ∨ t ∈ all := by
  induction all with
  | nil => exact fun h => .inl h
  | cons x rest ih =>
    intro sofar h
    rcases ih h with h | h
    · dsimp only at h
      split at h
      · exact .inl h
      · rcases List.mem_append.mp h with h | h
        · exact .inl h
        · exact .inr (by simp [List.mem_singleton.mp h])
    · exact .inr (by simp [h])

theorem plan_clear {s : State} {name n : String} (h : Todo.start n ∈ plan a s name) :
    ∃ f, a.find n = some f ∧ Clear f s := by
  rcases mem_once h with h | h
  · cases h
  · exact todo_clear h

theorem agenda_clear {s : State} {n : String} (h : Todo.start n ∈ agenda a s) :
    ∃ f, a.find n = some f ∧ Clear f s := by
  unfold agenda at h
  rcases List.mem_append.mp h with h | h
  · rcases List.mem_append.mp h with h | h
    · obtain ⟨w, _, h⟩ := List.mem_flatMap.mp h
      exact plan_clear h
    · unfold focus at h
      cases found : (s.wants.map fun w => plan a s w).find? fun way => !way.any Todo.isStuck with
      | none => simp [found] at h
      | some way =>
        rw [found] at h
        obtain ⟨w, _, rfl⟩ := List.mem_map.mp (List.mem_of_find?_eq_some found)
        exact plan_clear h
  · obtain ⟨w, _, h⟩ := List.mem_flatMap.mp (List.mem_filter.mp h).1
    exact plan_clear h

theorem nextMove_start {s : State} {n : String} (h : nextMove a s = some (.start n)) :
    ∃ f, a.find n = some f ∧ Clear f s := by
  unfold nextMove at h
  split at h
  · cases h
  · split at h
    · cases h
    · obtain ⟨t, ht, hm⟩ := List.exists_of_findSome?_eq_some h
      unfold Todo.move at hm
      split at hm
      · split at hm
        · cases hm
          exact agenda_clear ht
        · cases hm
      · split at hm <;> cases hm
      · cases hm

theorem tell_changes (f : Fact) (found : a.find f.name = some f) (line : Line)
    (spoken : f.spoken = some line) (s : State) :
    Changes a e 0 s (tell a f line s) := by
  unfold tell
  split
  · exact .refl s
  · dsimp only
    have said : Changes a e 0 s
        (utter { text := fill line (f.gather s.known), line := some f.name
                 inputs := f.gather s.known, roots := rootsOf a s.known a.depth (f.gather s.known)
                 core := fill (gist line) (f.gather s.known) } s) := by
      refine utter_changes _ s fun n h => ?_
      have same := Option.some.inj h
      subst same
      exact ⟨f, line, found, spoken, rfl, rfl⟩
    split
    · exact .then_ said (.same {})
    · exact said

theorem perform_changes (m : Move) (s : State) (next : nextMove a s = some m) :
    Changes a e 0 s (perform a now m s) := by
  unfold perform
  split
  · obtain ⟨f, found, clear⟩ := nextMove_start next
    rw [found]
    exact start_changes f (by rw [(Agent.find_mem found).2]; exact found) s clear
  · split
    · exact .refl s
    · rename_i f found
      have found : a.find f.name = some f := by rw [(Agent.find_mem found).2]; exact found
      split
      · rename_i line how
        exact tell_changes f found line (by simp [Fact.spoken, how]) s
      · rename_i line _ how
        exact tell_changes f found line (by simp [Fact.spoken, how]) s
      · exact .refl s
  · refine .then_ (utter_changes _ s ?_) (.same {})
    simp
  · exact .same {}

theorem honour_changes (s : State) : Changes a e 0 s (honour a now s) := by
  unfold honour
  cases found : (agenda a s).findSome? _ with
  | none => exact .refl s
  | some u =>
    obtain ⟨t, ht, hm⟩ := List.exists_of_findSome?_eq_some found
    split at hm
    · split at hm
      · cases hm
        obtain ⟨f, here, clear⟩ := agenda_clear ht
        unfold perform
        simp only [here, Option.map_some, Option.getD_some]
        exact start_changes f (by rw [(Agent.find_mem here).2]; exact here) s clear
      · cases hm
    · cases hm

theorem honour_same (s : State) : (honour a now s).thought = s.thought := by
  unfold honour
  cases found : (agenda a s).findSome? _ with
  | none => rfl
  | some u =>
    obtain ⟨t, _, hm⟩ := List.exists_of_findSome?_eq_some found
    split at hm
    · split at hm
      · cases hm
        unfold perform
        dsimp only
        cases a.find _ with
        | none => rfl
        | some f =>
          simp only [Option.map_some, Option.getD_some]
          unfold start launch tellWait utter
          dsimp only
          repeat' split
          all_goals rfl
      · cases hm
    · cases hm

theorem drive_changes (fuel : Nat) (s : State) : Changes a e 0 s (drive a now fuel s) := by
  induction fuel generalizing s with
  | zero => exact .refl s
  | succ fuel ih =>
    unfold drive
    split
    · rename_i m next
      exact .then_ (perform_changes m s next) (ih _)
    · exact .refl s

end Penny
