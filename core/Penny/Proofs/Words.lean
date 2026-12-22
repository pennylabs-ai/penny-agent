import Penny.Proofs.Guarantees

/-!
# What is said

Three guarantees about words. The question that comes before an act says the values aloud. When somebody
starts to speak, the voice stops. And what the model is told about its mistakes is made from its own
note and the configuration, never from what is known.
-/

namespace Penny

open scoped List

variable {a : Agent}

/-! ## One text in another -/

/-- `part` is in `text`, letter for letter. -/
def Within (part text : String) : Prop := ∃ before after, text = before ++ part ++ after

namespace Within

theorem refl (text : String) : Within text text := ⟨"", "", by simp⟩

theorem trans {x y z : String} (h : Within x y) (k : Within y z) : Within x z := by
  obtain ⟨b, c, rfl⟩ := h
  obtain ⟨b', c', rfl⟩ := k
  exact ⟨b' ++ b, c ++ c', by simp [String.append_assoc]⟩

theorem left {x y : String} (h : Within x y) (z : String) : Within x (y ++ z) :=
  h.trans ⟨"", z, by simp⟩

theorem right {x y : String} (h : Within x y) (z : String) : Within x (z ++ y) :=
  h.trans ⟨z, "", by simp⟩

end Within

namespace Text

/-- How many bytes these letters take. `String.splitOn` finds its way by counting bytes. -/
def size (letters : List Char) : Nat := (letters.map Char.utf8Size).sum

theorem size_append (x y : List Char) : size (x ++ y) = size x + size y := by simp [size]

theorem size_one (c : Char) : size [c] = c.utf8Size := by simp [size]

theorem size_zero : ∀ {letters : List Char}, size letters = 0 → letters = []
  | [], _ => rfl
  | c :: _, h => by have := c.utf8Size_pos; simp [size] at h; omega

theorem size_string (s : String) : s.utf8ByteSize = size s.toList := by
  have go : ∀ letters : List Char, (String.ofList letters).utf8ByteSize = size letters := by
    intro letters
    induction letters with
    | nil => rfl
    | cons c rest ih =>
      rw [← List.singleton_append, String.ofList_append, String.utf8ByteSize_append, ih]
      simp [size]
  rw [← go, String.ofList_toList]

/-- The letter that comes after the letters `front`. -/
theorem get_after {s : String} {front rest : List Char} {c : Char} (h : s.toList = front ++ c :: rest) :
    String.Pos.Raw.get s ⟨size front⟩ = c := by
  have go : ∀ (front : List Char) (n : Nat),
      String.Pos.Raw.utf8GetAux (front ++ c :: rest) ⟨n⟩ ⟨n + size front⟩ = c := by
    intro front
    induction front with
    | nil => intro n; simp [String.Pos.Raw.utf8GetAux, size]
    | cons d front ih =>
      intro n
      have := d.utf8Size_pos
      have := ih (n + d.utf8Size)
      simp only [size, List.map_cons, List.sum_cons, List.cons_append, String.Pos.Raw.utf8GetAux] at this ⊢
      rw [ite_eq_right (by simp; omega), ← Nat.add_assoc]
      exact this
  have := go front 0
  rw [Nat.zero_add] at this
  unfold String.Pos.Raw.get
  rw [h]; exact this

theorem next_after {s : String} {front rest : List Char} {c : Char} (h : s.toList = front ++ c :: rest) :
    String.Pos.Raw.next s ⟨size front⟩ = ⟨size (front ++ [c])⟩ := by
  rw [String.Pos.Raw.next, get_after h, size_append, size_one]; rfl

theorem at_end {s : String} {front : List Char} :
    String.Pos.Raw.atEnd s ⟨size front⟩ = true ↔ size s.toList ≤ size front := by
  simp [String.Pos.Raw.atEnd, size_string]

/-- `s` is only cut where `part` is. So far the letters `same` of it have been found, after `front`. -/
theorem split_within {s part : String} {b i j : String.Pos.Raw} {front same rest more : List Char}
    (hs : s.toList = front ++ same ++ rest) (hp : part.toList = same ++ more) (left : more ≠ [])
    (hi : i = ⟨size (front ++ same)⟩) (hj : j = ⟨size same⟩)
    (cut : 1 < (s.splitOnAux part b i j []).length) : Within part s := by
  generalize fresh : ([] : List String) = r at cut
  fun_induction String.splitOnAux s part b i j r generalizing front same rest more <;>
    subst fresh hi hj
  case case1 => exact absurd cut (Nat.lt_irrefl 1)
  all_goals
    obtain ⟨c, rest, rfl⟩ : ∃ c rest', rest = c :: rest' := by
      cases rest with
      | nil =>
        rw [List.append_nil] at hs
        exact absurd (at_end.mpr (Nat.le_of_eq (by rw [hs]))) ‹¬String.Pos.Raw.atEnd s _ = true›
      | cons c rest => exact ⟨c, rest, rfl⟩
    obtain ⟨d, more, rfl⟩ := List.exists_cons_of_ne_nil left
  -- The last letter of `part` has been found.
  case case2 i j found equal _ =>
    rw [get_after hs, get_after hp, beq_iff_eq] at equal
    subst equal
    have found := at_end.mp (by rw [← next_after hp]; exact found)
    rw [hp] at found
    obtain rfl : more = [] := size_zero (by simp [size] at found ⊢; omega)
    exact ⟨.ofList front, .ofList rest, by rw [← String.toList_inj]; simp [hs, hp]⟩
  -- One more letter of it has been found.
  case case3 i j unfinished equal ih =>
    rw [get_after hs, get_after hp, beq_iff_eq] at equal
    subst equal
    refine ih (front := front) (same := same ++ [c]) (rest := rest) (more := more) (by simp [hs])
      (by simp [hp]) ?_ (by simp only [i]; rw [next_after hs]; simp) (next_after hp) rfl cut
    rintro rfl
    exact unfinished (by simp only [j]; rw [next_after hp, at_end, hp]; exact Nat.le_refl _)
  -- It was not here, so the search goes on one letter after `front`.
  case case4 _ ih =>
    obtain ⟨e, tail, eq⟩ := List.exists_cons_of_ne_nil (l := same ++ c :: rest) (by simp)
    have hs' : s.toList = front ++ e :: tail := by rw [hs, ← eq, List.append_assoc]
    refine ih (front := front ++ [e]) (same := []) (rest := tail) (more := part.toList) (by simp [hs'])
      rfl (by simp [hp]) ?_ rfl rfl cut
    have : String.Pos.Raw.unoffsetBy ⟨size (front ++ same)⟩ ⟨size same⟩ = ⟨size front⟩ := by
      simp [String.Pos.Raw.unoffsetBy, size_append]
    rw [this, next_after hs', List.append_nil]

/-- What `has` finds is really there. -/
theorem has_within {hay needle : String} (h : has hay needle = true) : Within needle hay := by
  simp only [has, Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h
  have some_ : needle ≠ "" := by rintro rfl; simp at h
  unfold String.splitOn at h
  rw [ite_eq_right (by simpa using some_)] at h
  exact split_within (front := []) (same := []) rfl rfl (mt String.toList_eq_nil_iff.mp some_) rfl rfl h.2

end Text

/-! ## 1. The question says the values aloud -/

theorem intercalate_says {sep text : String} : ∀ {texts : List String}, text ∈ texts →
    Within text (sep.intercalate texts) := by
  intro texts
  induction texts with
  | nil => exact fun h => nomatch h
  | cons x rest ih =>
    intro h
    cases rest with
    | nil => rw [List.mem_singleton.mp h, String.intercalate_singleton]; exact .refl x
    | cons y rest =>
      rw [String.intercalate_cons_cons]
      rcases List.mem_cons.mp h with rfl | h
      · exact ((Within.refl _).left _).left _
      · exact (ih h).right _

/-- A placeholder is filled with the values of all its facts that are there. -/
theorem piece_says {facts : List String} {inputs : List Input} {fact : String} {i : Input}
    (mem : fact ∈ facts) (first : inputs.find? (fun i => i.fact == fact) = some i) :
    Within i.value.text ((Piece.value facts).fill inputs) := by
  have : i.value.text ∈ facts.filterMap fun fact =>
      (inputs.find? fun i => i.fact == fact).map fun i => i.value.text :=
    List.mem_filterMap.mpr ⟨fact, mem, by rw [first]; rfl⟩
  unfold Piece.fill
  dsimp only
  split
  · rename_i none_; rw [List.isEmpty_iff.mp none_] at this; cases this
  · exact intercalate_says this

/-- The part of a line that has to be heard names whatever the whole line names. -/
theorem gist_facts (line : Line) : Line.facts (gist line) = Line.facts line := by
  have go : ∀ (rest : Line) (split : Split), Line.facts split.kept = Line.facts split.seen →
      Line.facts (rest.foldl (fun (s : Split) piece =>
        let seen := s.seen ++ [piece]
        match piece with
        | .words _ => { s with seen := seen }
        | .value _ => { seen := seen, kept := seen }) split).kept = Line.facts (split.seen ++ rest) := by
    intro rest
    induction rest with
    | nil => intro split same; simpa using same
    | cons p rest ih =>
      intro split same
      rw [List.foldl_cons]
      cases p with
      | words text => rw [ih _ (by dsimp only; rw [same]; simp [Line.facts])]; simp
      | value facts => rw [ih _ rfl]; simp
  unfold gist
  dsimp only
  split
  · rfl
  · exact go line {} rfl

/-- **If a line names a fact, then its value is in the words that are said**, and in the part of them
that has to be heard. It may share its placeholder with other facts. -/
theorem fill_says {line : Line} {inputs : List Input} {fact : String} {i : Input}
    (named : fact ∈ Line.facts line) (first : inputs.find? (fun i => i.fact == fact) = some i) :
    Within i.value.text (fill line inputs) ∧ Within i.value.text (fill (gist line) inputs) := by
  have go : ∀ line : Line, fact ∈ Line.facts line → Within i.value.text (fill line inputs) := by
    intro line named
    obtain ⟨p, hp, mem⟩ := List.mem_flatMap.mp named
    cases p with
    | words text => cases mem
    | value facts =>
      obtain ⟨before, after, rfl⟩ := List.append_of_mem hp
      have joined : ∀ line : Line, fill line inputs = String.join (line.map fun p => p.fill inputs) := by
        intro line; simp [fill, String.join, List.foldl_map]
      rw [joined, List.map_append, List.map_cons, String.join_append, String.join_cons]
      exact ((piece_says mem first).left _).right _
  exact ⟨go line named, go (gist line) (by rw [gist_facts]; exact named)⟩

/-- What a question has to name was in what they heard of it, whether they heard all of it or talked
over the end. -/
theorem Asked.says (ok : Checked a) {fact : String} {inputs : List Input} {turn : Nat}
    {words text : String} {heard : Event} (h : Asked a fact inputs turn words text heard) {c g : Fact}
    (find : a.find fact = some c) {name : String} (needed : name ∈ c.needed)
    (its : a.find name = some g) (opens : g.open = true) (plain : g.secret = false) {i : Input}
    (first : inputs.find? (fun i => i.fact == name) = some i) : Within i.value.text text := by
  obtain ⟨f, line, button, find', how, rfl, heard⟩ := h
  rw [find] at find'; cases find'
  have says := fill_says (ok.named (Agent.find_mem find).1 how needed its opens plain) first
  rcases heard with ⟨_, rfl⟩ | ⟨_, has⟩
  · exact says.1
  · exact says.2.trans (Text.has_within has)

/-- A yes is about everything that the act is done with. -/
theorem Checked.covers (ok : Checked a) {f c : Fact} (h : f ∈ a.facts) (act : f.acts = true)
    {yes : String} (asks : yes ∈ f.needed) (find : a.find yes = some c) (confirms : c.confirms = true)
    {fact : String} (needed : fact ∈ f.needed) (other : fact ≠ yes) : fact ∈ c.needed := by
  obtain ⟨w, how⟩ : ∃ w, f.how = .run w := by
    unfold Fact.acts at act
    split at act
    · exact ⟨_, ‹_›⟩
    · cases act
  unfold Checked Agent.problems at ok
  simp only [List.append_eq_nil_iff, List.flatMap_eq_nil_iff] at ok
  have := ok.1.2 f h
  unfold howProblems workProblems at this
  simp only [how, List.append_eq_nil_iff] at this
  have := List.flatMap_eq_nil_iff.mp this.1.2 c (List.mem_filterMap.mpr ⟨yes, asks, find⟩)
  rw [ite_eq_right (by simp [confirms])] at this
  have := List.filterMap_eq_nil_iff.mp this fact needed
  simpa [(Agent.find_mem find).2, other] using this

/-- Only what is needed is gathered. -/
theorem gather_needed {f : Fact} {known : List Known} {i : Input} (h : i ∈ f.gather known) :
    i.fact ∈ f.needed := by
  unfold Fact.gather distinct at h
  rcases mem_distinct h with h | h
  · cases h
  obtain ⟨group, hg, h⟩ := List.mem_flatMap.mp h
  obtain ⟨way, hw, h⟩ := List.mem_flatMap.mp h
  obtain ⟨n, hn, h⟩ := List.mem_filterMap.mp h
  obtain ⟨k, found, rfl⟩ := Option.map_eq_some_iff.mp h
  exact List.mem_flatMap.mpr ⟨group, hg, List.mem_flatMap.mpr
    ⟨way, (List.mem_filter.mp hw).1, List.mem_map.mpr ⟨n, hn, (look_mem found).2.symm⟩⟩⟩

/-- A change takes back nothing that is to be done, and adds one thing at most. If that starts an act,
then with what was gathered from the notebook. -/
theorem change_out {e : Event} {n : Nat} {s t : State} (c : Change a e n s t) :
    t.out = s.out ∨ ∃ x, t.out = s.out ++ [x] ∧ ∀ id fact inputs, x = .run id fact inputs →
      ∃ f, a.find fact = some f ∧ (f.acts = true → inputs = agreed a s.known (f.gather s.known)) := by
  cases c with
  | other same => exact .inl same.out
  | signal _ x minor => exact .inr ⟨x, rfl, by rintro _ _ _ rfl; cases minor⟩
  | launch _ f r known read found id name new met own real acts =>
    exact .inr ⟨_, rfl, by rintro _ _ _ ⟨⟩; exact ⟨f, found, fun act => (acts act).2.1⟩⟩
  | say | voice | think => exact .inr ⟨_, rfl, by simp⟩
  | _ => exact .inl rfl

/-- An act is handed what was gathered from a notebook that says no more than the log. -/
def Gathered (a : Agent) (before : List Entry) : Entry → Prop
  | .did (.run _ fact inputs) => ∃ f s, a.find fact = some f ∧ Holds a before s
      ∧ (f.acts = true → inputs = agreed a s.known (f.gather s.known))
  | _ => True

theorem gathered (ok : Checked a) (events : List (Time × Event)) :
    Past (Gathered a) (play a events).2 := by
  refine (play_induction (I := fun log s => Holds a log s ∧ Past (Gathered a) log)
    (J := fun log e _ s => Holds a (during log e s) s ∧ Past (Gathered a) (during log e s))
    ⟨holds ok [], .nil⟩ ?_ ?_ (fun _ _ _ _ _ h => h) events).2
  · intro log e s h
    refine ⟨enter_holds h.1 e, ?_⟩
    rw [during_first rfl]
    exact h.2.snoc trivial
  · intro log e _ _ s t h c
    refine ⟨change_holds ok h.1 c, ?_⟩
    unfold during
    rcases change_out c with same | ⟨x, more, ran⟩
    · rw [same]; exact h.2
    · rw [more, during_did]
      refine h.2.snoc ?_
      unfold Gathered
      split
      · rename_i same
        cases same
        obtain ⟨f, find, all⟩ := ran _ _ _ rfl
        exact ⟨f, s, find, h.1, all⟩
      · trivial

/-- **The person has heard what they say yes to.** When an act that needs a yes is started, there was a
yes, as in `consent`. Now take any value that the act is handed and that the person said or picked, or
the model worked out, unless it is secret. Its text was in what they heard of the question, wherever
the question for this yes was put and heard. "The same value" means the same `data`, which is all that
application code receives. -/
theorem consent_named (ok : Checked a) {events : List (Time × Event)} {before : List Entry}
    {fact : String} {inputs : List Input} (h : Started a events before fact inputs)
    (act : a.isAct fact = true) {f : Fact} (find : a.find fact = some f) {n : Need}
    (needs : [[n]] ∈ f.allNeeds) (confirm : a.isConfirm n.fact = true) :
    ∃ covered, Agreed a before n.fact covered
      ∧ ∀ i ∈ inputs, ∀ g, a.find i.fact = some g → g.open = true → g.secret = false →
        ∃ x ∈ covered, x.fact = i.fact ∧ x.value.data = i.value.data
          ∧ ∀ turn words text heard, Asked a n.fact covered turn words text heard →
              Within x.value.text text := by
  obtain ⟨⟨f', find', met⟩, _⟩ := gate ok h
  rw [find] at find'; cases find'
  obtain ⟨way, hw, met⟩ := met [[n]] needs
  rw [List.mem_singleton.mp hw] at met
  obtain ⟨yes, hy, name, _⟩ := met n (by simp)
  rw [← name] at confirm ⊢
  obtain ⟨id, h⟩ := h
  obtain ⟨f', s, find', held, all⟩ := gathered ok events _ _ h
  rw [find] at find'; cases find'
  have act : f.acts = true := by simpa [Agent.isAct, find] using act
  obtain rfl := all act
  obtain ⟨k, hk, looked, fact', _⟩ := mem_gather (agreed_sub hy)
  obtain ⟨soft, agreed⟩ := (held.known k hk).yes (by rw [fact']; exact confirm)
  obtain ⟨c, there, confirms⟩ : ∃ c, a.find yes.fact = some c ∧ c.confirms = true := by
    cases found : a.find yes.fact with
    | none => simp [Agent.isConfirm, found] at confirm
    | some c => exact ⟨c, rfl, by simpa [Agent.isConfirm, found] using confirm⟩
  refine ⟨k.inputs, by rw [← fact']; exact agreed, fun i hi g its opens plain => ?_⟩
  have other : i.fact ≠ yes.fact := by
    intro same
    rw [same, there] at its; cases its
    unfold Fact.open at opens
    unfold Fact.confirms at confirms
    split at opens <;> simp_all
  obtain ⟨k', looked', some_⟩ := (agreed_covers hy confirm hi).resolve_left other
  rw [looked] at looked'; cases looked'
  -- The question says the first value that it has for this fact. The yes counts, so all of them are as now.
  obtain ⟨x, first⟩ : ∃ x, k.inputs.find? (fun x => x.fact == i.fact) = some x :=
    Option.isSome_iff_exists.mp (by simpa using some_)
  have hx := List.mem_of_find?_eq_some first
  have name : x.fact = i.fact := by simpa using List.find?_some first
  obtain ⟨y, found, same⟩ := look_inputs looked soft x hx
  obtain ⟨z, _, here, _, value, _⟩ := mem_gather (agreed_sub hi)
  rw [name, alive_find here] at found; cases found
  have needed := ok.covers (Agent.find_mem find).1 act (gather_needed (agreed_sub hy)) there confirms
    (gather_needed (agreed_sub hi)) other
  exact ⟨x, hx, name, by rw [← value, same],
    fun _ _ _ _ put => put.says ok there needed its opens plain first⟩

/-! ## 2. It stops -/

/-- What is to be done stays to be done, whatever comes later in the step. -/
theorem changes_out {e : Event} {n : Nat} {s t : State} (cs : Changes a e n s t) {x : Effect}
    (h : x ∈ s.out) : x ∈ t.out := by
  induction cs with
  | refl => exact h
  | tail _ c ih =>
    rcases change_out c with same | ⟨y, more, _⟩
    · rw [same]; exact ih h
    · rw [more]; exact List.mem_append.mpr (.inl (ih h))

/-- **It stops when somebody starts to speak.** If anything of ours is still on its way to them then,
the voice is told to stop in that very step, whatever has happened before. Only when the conversation
is over the engine says no more about it. -/
theorem stops_talking (events : List (Time × Event)) (now : Time)
    (playing : ∃ t ∈ (play a events).1.talk, t.hearing = .saying)
    (going : (play a events).1.over = false) :
    ∃ since, (play a (events ++ [(now, .speaking)])).2 = (play a events).2 ++ since
      ∧ .did .hush ∈ since := by
  unfold play at playing going ⊢
  rw [List.foldl_append]
  generalize events.foldl (playOne a) ({}, []) = sofar at playing going ⊢
  obtain ⟨s, log⟩ := sofar
  have going : ¬s.over = true := by simpa using going
  suffices hush : .hush ∈ (step a now .speaking s).out from
    ⟨.took .speaking :: (step a now .speaking s).out.map .did, rfl, by simp [hush]⟩
  have start : .hush ∈ (absorb a now .speaking (expire a now { s with out := [] })).out := by
    have : audible (dropThought (expire a now { s with out := [] })) = true := by
      unfold dropThought abandon
      rw [reopen_same]
      dsimp only
      split <;> split <;> simpa [audible, expire] using playing
    simp [absorb, this]
  have late := changes_out (overdue_changes (a := a) (now := now) (e := .speaking) _) start
  unfold step
  dsimp only
  rw [ite_eq_right going]
  split
  · exact late
  · exact changes_out (e := .speaking) (.then_ (giveUp_changes _) (.then_ (drive_changes _ _)
      (rest_changes _))) late

/-! ## 3. What the model is told about its mistakes -/

/-- What can be said about a note for `fact`. -/
def Note.remarks (n : Note) (fact : String) : List String :=
  [ "You cannot note " ++ fact ++ ".",
    "It is too early for " ++ fact ++ ".",
    n.value.text ++ " is not one of the choices for " ++ fact ++ ". Copy one as it is listed.",
    "That is too old to change " ++ fact ++ ". Quote what they have said since, or ask them.",
    "\"" ++ n.quote ++ "\" is too old for " ++ fact ++ ". They have to say it again.",
    "They did not say \"" ++ n.quote ++ "\" for " ++ fact ++ ".",
    "The quote for " ++ fact ++ " is missing. Copy what they said for it." ]

/-- What can be said about a wish. -/
def wantRemarks (want : String) : List String :=
  [ "They cannot ask for " ++ want ++ ".",
    want ++ " is being done already.",
    want ++ " is done already. Leave it, or ask them first if they want it once more.",
    want ++ " is done already, with the same values." ]

/-- What can be said about a what-if. -/
def Suppose.remarks (x : Suppose) : List String :=
  [ "There is no " ++ x.fact ++ ".",
    "Only a lookup can be tried out, not " ++ x.fact ++ ".",
    x.fact ++ " cannot be tried out.",
    x.fact ++ " has been tried too often.",
    "There is not enough to look up " ++ x.fact ++ " yet." ]

/-- What can be said about the facts in a note. -/
def Agent.remarks (a : Agent) (facts : List Note) : List String :=
  a.facts.flatMap fun f => facts.flatMap fun n => n.remarks f.name

/-- Every line that can be said about these notes. It is not made from what is known, but only from the
names in the configuration and from what the model itself has written. -/
def remarks (a : Agent) (notes : Notes) : List String :=
  notes.faults
    ++ a.remarks notes.facts
    ++ notes.want.flatMap wantRemarks
    ++ [tooEarly]
    ++ notes.suppose.flatMap fun x => x.remarks ++ a.remarks x.given

/-- From `s` to `t` only some of these lines were added to what the model has to correct. -/
def Adds (lines : List String) (s t : State) : Prop :=
  ∀ line ∈ t.refused, line ∈ s.refused ∨ line ∈ lines

namespace Adds

variable {lines more : List String} {s t u : State}

theorem none (h : t.refused = s.refused) : Adds lines s t := fun _ hl => .inl (h ▸ hl)

theorem then_ (h : Adds lines s t) (k : Adds lines t u) : Adds lines s u :=
  fun line hl => (k line hl).elim (h line) .inr

theorem one {why : String} (h : why ∈ lines) : Adds lines s (refuse why s) := by
  intro line hl
  rcases List.mem_append.mp hl with hl | hl
  · exact .inl hl
  · exact .inr (by rw [List.mem_singleton.mp hl]; exact h)

theorem wider (h : Adds lines s t) (sub : ∀ line ∈ lines, line ∈ more) : Adds more s t :=
  fun line hl => (h line hl).imp id (sub line)

theorem foldl {α : Type} {step : State → α → State} : ∀ {all : List α} {s : State},
    (∀ s, ∀ x ∈ all, Adds lines s (step s x)) → Adds lines s (all.foldl step s) := by
  intro all
  induction all with
  | nil => exact fun _ => .none rfl
  | cons x rest ih =>
    exact fun each => (each _ x (by simp)).then_ (ih fun s y hy => each s y (by simp [hy]))

end Adds

section
variable {now : Time}

theorem supplant_adds {lines : List String} (f : Fact) (text : String) (s : State) :
    Adds lines s (supplant f text s) := by
  unfold supplant; split <;> exact .none rfl

theorem takeNote_adds (f : Fact) (n : Note) (s : State) :
    Adds (n.remarks f.name) s (takeNote now f n s) := by
  have kept : ∀ value trust fresh, Adds (n.remarks f.name) s (keep now f value trust fresh s) := by
    intro value trust fresh
    unfold keep insist reconsider
    dsimp only
    repeat' split
    all_goals first
      | exact .none rfl
      | exact .one (by simp [Note.remarks])
      | exact .then_ (supplant_adds f _ s) (.one (by simp [Note.remarks]))
  have said : ∀ value old, Adds (n.remarks f.name) s (keepSaid now f value n.quote old s) := by
    intro value old
    unfold keepSaid
    dsimp only
    repeat' split
    all_goals first | exact kept _ _ _ | exact .none rfl | exact .one (by simp [Note.remarks])
  unfold takeNote
  repeat' first | split | dsimp only
  all_goals first
    | exact kept _ _ _ | exact said _ _ | exact supplant_adds f _ s | exact .none rfl
    | exact .one (by simp [Note.remarks])

theorem want_adds (shown : List String) (new : Bool) (w : String) (s : State) :
    Adds (wantRemarks w) s (want a shown new w s) := by
  unfold want
  split
  · exact .one (by simp [wantRemarks])
  · rename_i f find
    have name : f.name = w := by
      split at find
      · exact (Agent.find_mem find).2
      · cases find
    unfold urge retry
    dsimp only
    repeat' split
    all_goals first | exact .none rfl | exact .one (by simp [wantRemarks, name])

theorem takeAll_adds (notes : List Note) (s : State) :
    Adds (a.remarks notes) s (takeAll a now notes s) := by
  refine .foldl fun s f hf => ?_
  split
  · rename_i n found
    refine (takeNote_adds f n s).wider fun line hl => ?_
    simp only [Agent.remarks, List.mem_flatMap]
    exact ⟨f, hf, n, List.mem_of_find?_eq_some found, hl⟩
  · exact .none rfl

theorem suppose_adds (x : Suppose) (s : State) :
    Adds (x.remarks ++ a.remarks x.given) s (suppose a now s x) := by
  unfold suppose
  split
  · exact .one (by simp [Suppose.remarks])
  · rename_i f find
    have name := (Agent.find_mem find).2
    dsimp only
    repeat' split
    all_goals first
      | exact .one (by simp [Suppose.remarks, name])
      | exact .none rfl
      | (intro line hl
         rcases List.mem_append.mp hl with hl | hl
         · exact .inl hl
         · refine .inr (List.mem_append.mpr (.inr ?_))
           exact (takeAll_adds x.given _ line hl).resolve_left (by simp))
      | unfold launch; dsimp only; split <;> exact .none rfl

theorem handOff_refused (reason : String) (s : State) : (handOff reason s).refused = s.refused := by
  unfold handOff abandon
  dsimp only
  split <;> rfl

theorem hold_refused (new : Bool) (back : List Input) (s : State) :
    (hold new back s).refused = s.refused := by
  unfold hold
  repeat' split
  all_goals rfl

theorem seek_refused (notes : Notes) (s : State) : (seek a notes s).refused = s.refused := by
  unfold seek
  split
  all_goals rfl

theorem honour_adds {lines : List String} (s : State) : Adds lines s (honour a now s) := by
  refine .none ?_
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

theorem part_adds (notes : Notes) (new asked : Bool) (s : State) : Adds [tooEarly] s (part a notes new asked s) := by
  unfold part
  repeat' split
  · exact .none rfl
  · exact .one (by simp)
  · exact .none rfl

/-- **What is known does not get into what the model is told about its mistakes.** Every line that is
added when notes are taken is one of the `remarks`, and those are made without the state. So a secret
that the engine knows cannot reach the model that way. -/
theorem mistakes_kept (seen : Thought) (notes : Notes) (s : State) :
    ∀ line ∈ (takeNotes a now seen notes s).refused, line ∈ s.refused ∨ line ∈ remarks a notes := by
  suffices h : Adds (remarks a notes) s (takeNotes a now seen notes s) from h
  have faults : ∀ v : State, v.refused = s.refused ++ notes.faults → Adds (remarks a notes) s v :=
    fun v same line hl => (List.mem_append.mp (same ▸ hl)).imp id fun hl => by simp [remarks, hl]
  have facts : ∀ s, Adds (remarks a notes) s (takeAll a now notes.facts s) := by
    refine fun s => (takeAll_adds notes.facts s).wider fun line hl => ?_
    simp only [remarks, List.mem_append]
    exact .inl (.inl (.inl (.inr hl)))
  have wants : ∀ new p s, Adds (remarks a notes) s
      ((notes.want.filter p).reverse.foldl (fun s w => want a seen.wants new w s) s) := by
    refine fun new p s => .foldl fun s w hw => (want_adds seen.wants new w s).wider fun line hl => ?_
    simp only [remarks, List.mem_append, List.mem_flatMap]
    exact .inl (.inl (.inr ⟨w, (List.mem_filter.mp (List.mem_reverse.mp hw)).1, hl⟩))
  have supposed : ∀ s, Adds (remarks a notes) s (notes.suppose.foldl (suppose a now) s) := by
    refine fun s => .foldl fun s x hx => (suppose_adds x s).wider fun line hl => ?_
    simp only [remarks, List.mem_append, List.mem_flatMap]
    exact .inr ⟨x, hx, List.mem_append.mp hl⟩
  have passed : ∀ s : State, (passOn notes.want s).refused = s.refused := by
    intro s; unfold passOn; split <;> rfl
  unfold takeNotes
  dsimp only
  generalize start : (if s.agreed.isNone = true then _ else honour a now _) = u
  have first : Adds (remarks a notes) s u := by
    subst start
    split
    · exact faults _ rfl
    · exact .then_ (faults _ rfl) (honour_adds _)
  clear start
  have taken : ∀ p new back, Adds (remarks a notes) s (seek a notes (hold new back (notes.suppose.foldl
      (suppose a now) (passOn notes.want ((notes.want.filter p).reverse.foldl
        (fun v w => want a seen.wants s.unread w v) (takeAll a now notes.facts u)))))) :=
    fun p new back => .then_ (.then_ (.then_ (.then_ (.then_ (.then_ first (facts _)) (wants s.unread p _))
      (.none (passed _))) (supposed _)) (.none (hold_refused new back _))) (.none (seek_refused notes _))
  generalize inner : seek a notes _ = w
  have noted : Adds (remarks a notes) s w := by
    subst inner
    exact taken _ _ _
  clear inner
  generalize made : part a notes s.unread seen.parting _ = v
  have parted : Adds (remarks a notes) s v := by
    subst made
    refine .then_ noted (.then_ ?_ ((part_adds notes _ _ _).wider fun line hl => ?_))
    · exact .none rfl
    · simp only [remarks, List.mem_append]
      exact .inl (.inr hl)
  clear made
  split
  · exact .then_ parted (.none (handOff_refused _ _))
  · split
    · exact .then_ parted (.none rfl)
    · exact parted

end

end Penny
