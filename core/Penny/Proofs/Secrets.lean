import Penny.Brief

/-!
# The model cannot be made to tell what it was never told

What the model is shown would be the same, letter for letter, if every secret value in the notebook
were blotted out, and if every reference text whose needs are not met were empty. So nothing it says
can give them away.
-/

namespace Penny

/-! ## Secret values -/

/-- Blots out what a secret value says. That it is known, and whether two of them are the same, is
still there. -/
def Known.blot (a : Agent) (k : Known) : Known :=
  if a.isSecret k.fact then { k with value := { k.value with text := "", items := [] } } else k

def Deed.blot (a : Agent) (d : Deed) : Deed :=
  if a.isSecret d.fact then { d with value := { d.value with text := "", items := [] } } else d

def State.blot (a : Agent) (s : State) : State :=
  { s with known := s.known.map (Known.blot a), deeds := s.deeds.map (Deed.blot a) }

section
variable {a : Agent}

theorem blot_same (k : Known) : (k.blot a).fact = k.fact ∧ (k.blot a).trust = k.trust
    ∧ (k.blot a).inputs = k.inputs ∧ (k.blot a).firm = k.firm
    ∧ (k.blot a).value.data = k.value.data ∧ (k.blot a).value.number = k.value.number := by
  unfold Known.blot; split <;> simp

theorem alive_blot (known : List Known) : ∀ (fuel : Nat) (fact : String),
    alive fuel (known.map (Known.blot a)) fact = (alive fuel known fact).map (Known.blot a) := by
  intro fuel
  induction fuel with
  | zero => intro fact; rfl
  | succ fuel ih =>
    intro fact
    unfold alive
    rw [List.find?_map]
    have : ((fun k : Known => k.fact == fact) ∘ Known.blot a) = fun k => k.fact == fact := by
      funext k; simp [blot_same]
    rw [this]
    cases known.find? fun k => k.fact == fact with
    | none => rfl
    | some k =>
      simp only [Option.map_some, (blot_same k).2.2.1, (blot_same k).2.2.2.1, ih]
      have go : ∀ c d : Bool, c = d → (if c = true then some (k.blot a) else none)
          = (if d = true then some k else none).map (Known.blot a) := by
        rintro c _ rfl; split <;> rfl
      refine go _ _ ?_
      congr 1; funext i
      cases alive fuel known i.fact <;> simp [blot_same]

theorem look_blot (known : List Known) (fact : String) :
    look (known.map (Known.blot a)) fact = (look known fact).map (Known.blot a) := by
  unfold look; rw [List.length_map]; exact alive_blot known _ fact

theorem holds_blot (known : List Known) (n : Need) :
    n.holds (known.map (Known.blot a)) = n.holds known := by
  unfold Need.holds
  rw [look_blot]
  cases look known n.fact with
  | none => rfl
  | some k =>
    simp only [Option.map_some, (blot_same k).2.1]
    congr 1
    unfold Test.passes
    split <;> simp [blot_same]

theorem ready_blot (known : List Known) (f : Fact) :
    f.ready (known.map (Known.blot a)) = f.ready known := by
  unfold Fact.ready; simp only [holds_blot]

theorem current_blot (known : List Known) (inputs : List Input) :
    current inputs (known.map (Known.blot a)) = current inputs known := by
  unfold current
  congr; funext i
  rw [look_blot]
  cases look known i.fact <;> simp [blot_same]

theorem factHolds_blot (s : State) (f : Fact) : f.holds (s.blot a) = f.holds s := by
  unfold Fact.holds State.blot
  dsimp only
  rw [look_blot, ready_blot]
  split <;> simp

theorem todoLine_blot (s : State) (f : Fact) : todoLine f (s.blot a) = todoLine f s := by
  unfold todoLine refusedLine wornLine State.blot
  simp only [current_blot]

theorem settledWork_blot (s : State) (f : Fact) :
    settledWork a f (s.blot a) = settledWork a f s := by
  unfold settledWork running blocked attempts State.blot
  simp only [current_blot]

theorem finalStep_blot (s : State) (f : Fact) : finalStep f (s.blot a) = finalStep f s := by
  unfold finalStep
  simp only [todoLine_blot]

theorem unfit_blot {known : List Known} {fact : String} {k : Known} {g : Fact}
    (h : look known fact = some k) (find : a.find fact = some g) :
    g.unfit (k.blot a).value = g.unfit k.value := by
  have name : k.fact = fact := by
    unfold look alive at h
    split at h
    · cases h
    · rename_i x found
      split at h
      · cases h; simpa using List.find?_some found
      · cases h
  unfold Fact.unfit
  cases secret : g.secret with
  | true => simp
  | false =>
    have : k.blot a = k := by
      unfold Known.blot
      simp [Agent.isSecret, name, find, secret]
    rw [this]

theorem todo_blot (s : State) : ∀ (fuel : Nat) (name : String),
    todo a (s.blot a) fuel name = todo a s fuel name := by
  intro fuel
  induction fuel with
  | zero => intro name; rfl
  | succ fuel ih =>
    intro name
    unfold todo
    simp only [factHolds_blot, settledWork_blot, finalStep_blot,
      show (s.blot a).known = s.known.map (Known.blot a) from rfl, holds_blot, look_blot, ih]
    cases a.find name with
    | none => rfl
    | some f =>
      dsimp only
      have go : ∀ x y : List Todo, x = y →
          (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!x.isEmpty) = true then x else finalStep f s)
          = (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!y.isEmpty) = true then y else finalStep f s) := by
        rintro x _ rfl; rfl
      refine go _ _ ?_
      congr 1; funext group
      split
      · rfl
      · congr 1
        refine List.map_congr_left fun n _ => ?_
        cases looked : look s.known n.fact with
        | none => rfl
        | some k =>
          cases find : a.find n.fact with
          | none => rfl
          | some g => simp only [Option.map_some, unfit_blot looked find]

theorem plan_blot (s : State) (name : String) : plan a (s.blot a) name = plan a s name := by
  unfold plan; rw [todo_blot]

theorem missing_blot (s : State) : missing a (s.blot a) = missing a s := by
  unfold missing focus
  simp only [plan_blot]
  rfl

theorem knownLines_blot (s : State) : knownLines a (s.blot a) = knownLines a s := by
  unfold knownLines State.blot
  dsimp only
  rw [← List.map_reverse, List.filterMap_map]
  congr; funext k
  simp only [Function.comp, (blot_same k).1, look_blot]
  cases find : a.find k.fact with
  | none => rfl
  | some f =>
    dsimp only
    split
    · cases looked : look s.known k.fact with
      | none => rfl
      | some x =>
        have name : x.fact = k.fact := by
          unfold look alive at looked
          split at looked
          · cases looked
          · rename_i y found
            split at looked
            · cases looked; simpa using List.find?_some found
            · cases looked
        simp only [Option.map_some]
        congr 1
        unfold Known.brief
        cases secret : f.secret with
        | true => rfl
        | false =>
          have : x.blot a = x := by
            unfold Known.blot
            simp [Agent.isSecret, name, find, secret]
          rw [this]
    · rfl

theorem deeds_blot (s : State) :
    (s.blot a).deeds.map (deedLine a) = s.deeds.map (deedLine a) := by
  unfold State.blot
  dsimp only
  rw [List.map_map]
  congr; funext d
  unfold deedLine Deed.blot
  cases secret : a.isSecret d.fact <;> simp [secret]

/-- **Secrets stay secret.** What the model is shown is the same whatever the secret values in the
notebook are. -/
theorem secrets_kept (s : State) : brief a (s.blot a) = brief a s := by
  have situations : situation a (s.blot a) = situation a s := by
    unfold situation openLines wantLines shelvedLines closingLines refusedLine wornLine
    rw [knownLines_blot, deeds_blot, missing_blot]
    simp only [plan_blot]
    have ready : ∀ f : Fact, f.ready (s.blot a).known = f.ready s.known := fun f => ready_blot _ f
    have same : ∀ inputs, current inputs (s.blot a).known = current inputs s.known :=
      fun inputs => current_blot _ inputs
    simp only [ready, same]
    rfl
  unfold brief
  rw [situations]
  rfl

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

theorem finalStep_lock (s : State) (f : Fact) : finalStep (f.lock known) s = finalStep f s :=
  lock_same (fun f => finalStep f s) (by intro f _ how; simp [finalStep, how]) f

theorem settledWork_lock (s : State) (f : Fact) :
    settledWork (a.lock known) (f.lock known) s = settledWork a f s := by
  rw [lock_same (fun f => settledWork (a.lock known) f s)
    (by intro f _ how; simp [settledWork, how]) f]
  unfold settledWork blocked lasting
  simp only [isConfirm_lock]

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
        find_lock, ih]
      have go : ∀ x y : List Todo, x = y →
          (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!x.isEmpty) = true then x else finalStep f s)
          = (if f.holds s = true then []
            else if (!(settledWork a f s).isEmpty) = true then settledWork a f s
            else if (!y.isEmpty) = true then y else finalStep f s) := by
        rintro x _ rfl; rfl
      refine go _ _ ?_
      congr 1; funext group
      split
      · rfl
      · congr 1
        refine List.map_congr_left fun n _ => ?_
        cases look s.known n.fact with
        | none => rfl
        | some k =>
          cases a.find n.fact with
          | none => rfl
          | some g => simp only [Option.map_some, unfit_lock]

theorem plan_lock (s : State) (name : String) : plan (a.lock known) s name = plan a s name := by
  unfold plan
  have : (a.lock known).depth = a.depth := by simp [Agent.depth, Agent.lock]
  rw [this, todo_lock]

theorem missing_lock (s : State) : missing (a.lock known) s = missing a s := by
  unfold missing focus
  simp only [plan_lock]

theorem facts_lock {β : Type} (g : Fact → Option β) (same : ∀ f, g (f.lock known) = g f) :
    (a.lock known).facts.filterMap g = a.facts.filterMap g := by
  unfold Agent.lock
  rw [List.filterMap_map, show g ∘ Fact.lock known = g from funext same]

theorem system_lock : (a.lock known).system = a.system := by
  have common : (a.lock known).common = a.common := by
    refine facts_lock _ fun f => ?_
    rcases lock_cases (known := known) f with same | ⟨same, ⟨text, how⟩, needs, _⟩
    · rw [same]
    · rw [same]; simp [how, needs]
  have menu : (a.lock known).menu = a.menu := by
    unfold Agent.menu
    refine congrArg (fun g => a.can.filterMap g) (funext fun name => ?_)
    exact asked_lock _ (fun f => by rw [lock_about]) name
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
  unfold Agent.system
  rw [common, menu, notable, lookups]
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
      simp only [plan_lock, aboutOf_lock, isConfirm_lock]
    have shelved : shelvedLines (a.lock s.known) s = shelvedLines a s := by
      refine facts_lock _ fun f => ?_
      simp only [lock_confirms, lock_about, refusedLine, wornLine, lock_name]
      rfl
    have closing : closingLines (a.lock s.known) s = closingLines a s := by
      unfold closingLines
      rw [missing_lock]
      have : ∀ w : Option String,
          ((w.bind fun w => (a.lock s.known).find w).map fun f => f.allNeeds)
            = (w.bind fun w => a.find w).map fun f => f.allNeeds := by
        intro w
        cases w with
        | none => rfl
        | some w => exact asked_lock _ lock_allNeeds w
      simp only [plan_lock, this, funext isConfirm_lock]
    have question : questionLines (a.lock s.known) s = questionLines a s := by
      unfold questionLines
      simp only [wantsButton_lock]
    unfold situation
    rw [known_, open_, deeds, wants, shelved, closing, question]
  unfold brief
  rw [situations, system_lock]

end

end Penny
