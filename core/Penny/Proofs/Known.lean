import Penny.State

/-!
# What an entry of the notebook stands on

An entry counts only while everything it was built from still has the same value, and what is handed
to application code is taken from entries that count. `Current` in `Evidence.lean` says what that
means for the log.
-/

namespace Penny

/-- There is only one entry that `look` can find, however deep it looks. -/
theorem alive_find {fuel : Nat} {known : List Known} {fact : String} {k : Known}
    (h : alive fuel known fact = some k) : known.find? (fun k => k.fact == fact) = some k := by
  cases fuel with
  | zero => simp [alive] at h
  | succ fuel =>
    unfold alive at h
    split at h
    · cases h
    · rename_i x found
      split at h
      · cases h; exact found
      · cases h

theorem look_mem {known : List Known} {fact : String} {k : Known} (h : look known fact = some k) :
    k ∈ known ∧ k.fact = fact :=
  ⟨List.mem_of_find?_eq_some (alive_find h), by simpa using List.find?_some (alive_find h)⟩

/-- One level of it, with the entry that is found. -/
theorem look_inputs {known : List Known} {fact : String} {k : Known} (h : look known fact = some k)
    (soft : k.firm = false) : ∀ i ∈ k.inputs, ∃ x,
      known.find? (fun x => x.fact == i.fact) = some x ∧ x.value.data = i.value.data := by
  intro i hi
  unfold look alive at h
  split at h
  · cases h
  · split at h
    · rename_i all
      cases h
      simp only [Bool.and_eq_true] at all
      have := List.all_eq_true.mp all.2 i hi
      split at this
      · rename_i x found
        exact ⟨x, alive_find found, by simpa using this⟩
      · simp [soft] at this
    · cases h

theorem mem_distinct {i : Input} : ∀ {all sofar : List Input},
    i ∈ all.foldl (fun all i => if all.any fun x => x.fact == i.fact then all else all ++ [i]) sofar →
    i ∈ sofar ∨ i ∈ all := by
  intro all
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

/-- What is gathered are values that count now. -/
theorem mem_gather {f : Fact} {known : List Known} {i : Input} (h : i ∈ f.gather known) :
    ∃ k ∈ known, look known i.fact = some k ∧ k.fact = i.fact ∧ k.value = i.value
      ∧ k.trust = i.trust := by
  unfold Fact.gather distinct at h
  rcases mem_distinct h with h | h
  · cases h
  obtain ⟨group, _, h⟩ := List.mem_flatMap.mp h
  obtain ⟨way, _, h⟩ := List.mem_flatMap.mp h
  obtain ⟨n, _, h⟩ := List.mem_filterMap.mp h
  cases found : look known n.fact with
  | none => simp [found] at h
  | some k =>
    simp [found] at h
    subst h
    obtain ⟨mem, name⟩ := look_mem found
    exact ⟨k, mem, by simpa [name] using found, rfl, rfl, rfl⟩

/-- What has been kept stays. -/
theorem distinct_keeps {x : Input} (all : List Input) : ∀ sofar : List Input, x ∈ sofar →
    x ∈ all.foldl (fun all i => if all.any fun x => x.fact == i.fact then all else all ++ [i]) sofar := by
  induction all with
  | nil => exact fun _ h => h
  | cons y rest ih =>
    intro sofar h
    rw [List.foldl_cons]
    split
    · exact ih _ h
    · exact ih _ (by simp [h])

/-- Of every fact there is one left. -/
theorem distinct_mem {i : Input} (all : List Input) : ∀ sofar : List Input, i ∈ all →
    ∃ x ∈ all.foldl (fun all i => if all.any fun x => x.fact == i.fact then all else all ++ [i]) sofar,
      x.fact = i.fact := by
  induction all with
  | nil => exact fun _ h => nomatch h
  | cons y rest ih =>
    intro sofar h
    rw [List.foldl_cons]
    rcases List.mem_cons.mp h with rfl | h
    · split
      · rename_i there
        obtain ⟨x, hx, same⟩ := List.any_eq_true.mp there
        exact ⟨x, distinct_keeps rest _ hx, by simpa using same⟩
      · exact ⟨i, distinct_keeps rest _ (by simp), rfl⟩
    · exact ih _ h

/-- If what `f` needs is there, then what is gathered for it is enough. -/
theorem gather_met {f : Fact} {known : List Known} (h : f.ready known = true) :
    f.metBy (f.gather known) = true := by
  unfold Fact.metBy
  refine List.all_eq_true.mpr fun group hg => ?_
  obtain ⟨way, hw, good⟩ := List.any_eq_true.mp (List.all_eq_true.mp h group hg)
  refine List.any_eq_true.mpr ⟨way, hw, List.all_eq_true.mpr fun n hn => ?_⟩
  have holds := List.all_eq_true.mp good n hn
  unfold Need.holds at holds
  cases found : look known n.fact with
  | none => simp [found] at holds
  | some k =>
    have name := (look_mem found).2
    have there : ({ fact := k.fact, value := k.value, trust := k.trust } : Input)
        ∈ f.allNeeds.flatMap fun group =>
          (group.filter fun way => way.all fun n => n.holds known).flatMap fun way =>
            way.filterMap fun n =>
              (look known n.fact).map fun k => { fact := k.fact, value := k.value, trust := k.trust } :=
      List.mem_flatMap.mpr ⟨group, hg, List.mem_flatMap.mpr ⟨way, List.mem_filter.mpr ⟨hw, good⟩,
        List.mem_filterMap.mpr ⟨n, hn, by rw [found]; rfl⟩⟩⟩
    obtain ⟨i, hi, same⟩ := distinct_mem _ [] there
    have hi : i ∈ f.gather known := hi
    obtain ⟨x, _, here, _, value, trust⟩ := mem_gather hi
    have same : i.fact = n.fact := same.trans name
    rw [same, found] at here; cases here
    unfold Need.metBy
    refine List.any_eq_true.mpr ⟨i, hi, ?_⟩
    rw [found] at holds
    simpa [same, ← value, ← trust] using holds

theorem agreed_sub {a : Agent} {known : List Known} {inputs : List Input} {i : Input}
    (h : i ∈ agreed a known inputs) : i ∈ inputs :=
  (List.mem_filter.mp h).1

/-- If there is a yes among what is handed over, then all the rest was in the question. -/
theorem agreed_covers {a : Agent} {known : List Known} {inputs : List Input} {yes i : Input}
    (hy : yes ∈ agreed a known inputs) (confirm : a.isConfirm yes.fact = true)
    (h : i ∈ agreed a known inputs) : i.fact = yes.fact
      ∨ ∃ k, look known yes.fact = some k ∧ ∃ x ∈ k.inputs, x.fact = i.fact := by
  have := List.all_eq_true.mp (List.mem_filter.mp h).2 yes
    (List.mem_filter.mpr ⟨agreed_sub hy, confirm⟩)
  simp only [Bool.or_eq_true, beq_iff_eq] at this
  rcases this with same | this
  · exact .inl same.symm
  · right
    cases found : look known yes.fact with
    | none => simp [found] at this
    | some k =>
      simp only [found, Option.map_some, Option.getD_some, List.any_eq_true, beq_iff_eq] at this
      exact ⟨k, rfl, this⟩

theorem learn_mem {known : List Known} {k x : Known} (h : x ∈ learn known k) :
    x = k ∨ x ∈ known ∧ x.fact ≠ k.fact := by
  rcases List.mem_cons.mp h with rfl | h
  · exact .inl rfl
  · exact .inr ⟨(List.mem_filter.mp h).1, by simpa using (List.mem_filter.mp h).2⟩

/-- What is put out of date stays what it was. -/
theorem retire_mem {known : List Known} {facts : List String} {x : Known}
    (h : x ∈ retire known facts) : ∃ k ∈ known, k.fact = x.fact ∧ k.value = x.value
      ∧ k.trust = x.trust ∧ k.inputs = x.inputs ∧ k.firm = x.firm := by
  obtain ⟨k, hk, rfl⟩ := List.mem_map.mp h
  refine ⟨k, hk, ?_⟩
  split <;> exact ⟨rfl, rfl, rfl, rfl, rfl⟩

theorem forget_mem {known : List Known} {facts : List String} {x : Known}
    (h : x ∈ forget known facts) : x ∈ known ∧ x.fact ∉ facts :=
  ⟨(List.mem_filter.mp h).1, by simpa using (List.mem_filter.mp h).2⟩

end Penny
