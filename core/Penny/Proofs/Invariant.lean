import Penny.Proofs.Evidence

/-!
# Every change keeps the notebook honest
-/

namespace Penny

open scoped List

variable {a : Agent} {e : Event} {before : List Entry}

theorem isAct_of {f : Fact} (find : a.find f.name = some f) : a.isAct f.name = f.acts := by
  simp [Agent.isAct, find]

theorem isConfirm_of {name : String} {f : Fact} (find : a.find name = some f) :
    a.isConfirm name = f.confirms := by simp [Agent.isConfirm, find]

/-- Nothing that the log has to back up was added. -/
theorem Holds.less {log : List Entry} {s t : State} (h : Holds a log s) (talk : t.talk = s.talk)
    (question : ∀ q, t.question = some q → s.question = some q)
    (thought : ∀ x q, t.thought = some x → x.question = some q →
      ∃ y, s.thought = some y ∧ y.question = some q ∧ x.id = y.id ∧ x.reading = y.reading
        ∧ x.guess = y.guess ∧ x.draft = y.draft)
    (notes : ∀ x given_, t.thought = some x → x.notes = some given_ →
      ∃ y, s.thought = some y ∧ y.notes = some given_ ∧ x.id = y.id)
    (known : ∀ k ∈ t.known, k ∈ s.known) (runs : t.runs = s.runs) (failures : t.failures = s.failures)
    (nextId : s.nextId ≤ t.nextId) : Holds a log t where
  talk := by rw [talk]; exact h.talk
  theirs x hx who := by
    rw [talk] at hx
    obtain ⟨heard, id, said⟩ := h.theirs x hx who
    exact ⟨heard, Nat.lt_of_lt_of_le id nextId, said⟩
  question q hq := by rw [talk]; exact h.question q (question q hq)
  thought x q hx hq := by
    obtain ⟨y, hy, hq, id, reading, guess, draft⟩ := thought x q hx hq
    unfold BeingRead
    rw [talk, id, reading, guess, draft]
    exact h.thought y q hy hq
  notes x all hx hn := by
    obtain ⟨y, hy, hn, id⟩ := notes x all hx hn
    rw [id]; exact h.notes y all hy hn
  known k hk := h.known k (known k hk)
  runs := by rw [runs]; exact h.runs
  failures := by rw [failures]; exact h.failures
  fresh id fact inputs hx := Nat.lt_of_lt_of_le (h.fresh id fact inputs hx) nextId
  single := h.single
  started := by rw [runs, failures]; exact h.started
  past := h.past

theorem Holds.same {log : List Entry} {s t : State} (h : Holds a log s) (same : Same s t) :
    Holds a log t :=
  h.less same.talk (by rw [same.question]; exact fun _ hq => hq)
    (by rw [same.thought]; exact fun x q hx hq => ⟨x, hx, hq, rfl, rfl, rfl, rfl⟩)
    (by rw [same.thought]; exact fun x _ hx hn => ⟨x, hx, hn, rfl⟩)
    (by rw [same.known]; exact fun k hk => hk) same.runs same.failures
    (Nat.le_of_eq same.nextId.symm)

theorem Holds.outs {log : List Entry} {s : State} (h : Holds a log s) (out : List Effect) :
    Holds a log { s with out := out } where
  talk := h.talk
  theirs := h.theirs
  question := h.question
  thought := h.thought
  notes := h.notes
  known := h.known
  runs := h.runs
  failures := h.failures
  fresh := h.fresh
  single := h.single
  started := h.started
  past := h.past

theorem Holds.learn {log : List Entry} {s : State} (h : Holds a log s) {k : Known}
    (backed : Backed a log k) : Holds a log { s with known := learn s.known k } where
  talk := h.talk
  theirs := h.theirs
  question := h.question
  thought := h.thought
  notes := h.notes
  known x hx := by
    rcases learn_mem hx with rfl | hx
    · exact backed
    · exact h.known x hx.1
  runs := h.runs
  failures := h.failures
  fresh := h.fresh
  single := h.single
  started := h.started
  past := h.past

/-- A choice is one that the application supplied. -/
theorem Holds.chosen (ok : Checked a) {log : List Entry} {s : State} (h : Holds a log s) {f : Fact}
    (mem : f ∈ a.facts) {list : String} (how : f.how = .pick list) {value : Value}
    (offered : ∃ x ∈ s.known, x.fact = list ∧ ∃ item ∈ x.value.items, value = item.value) :
    ∃ v, Vouched a log list v ∧ ∃ item ∈ v.items, value = item.value := by
  obtain ⟨x, hx, same, item, choice, value⟩ := offered
  refine ⟨x.value, ?_, item, choice, value⟩
  have backed := h.known x hx
  obtain ⟨g, found, shut, plain⟩ := ok.supplied mem how
  exact same ▸ backed.sure (backed.closed g (by rw [same]; exact found) shut plain)

/-- What the model notes with the words of the person is quoted. -/
theorem noting_quoted {log : List Entry} {s : State} (h : Holds a log s) {fact : String}
    {value : Value} {trust : Trust} (noting : Noting a s fact value trust) (heard : trust = .heard) :
    Quoted a log fact value := by
  obtain ⟨t, notes, n, thought, handed, mem, means, said⟩ := noting
  obtain ⟨first, said⟩ := said heard
  unfold quoted at said
  simp only [Bool.and_eq_true, Bool.not_eq_true'] at said
  refine ⟨n, _, ⟨t.id, notes, h.notes t notes thought handed, mem, means⟩, said.1, said.2, ?_⟩
  intro part hp
  obtain ⟨u, hu, rfl⟩ := List.mem_map.mp hp
  obtain ⟨hu, who⟩ := List.mem_filter.mp hu
  simp only [Bool.and_eq_true, beq_iff_eq, Bool.not_eq_true'] at who
  exact (h.theirs u hu who.1.1).2.2 who.2

/-- Whatever the model notes, there is a note of it. -/
theorem noting_noted {log : List Entry} {s : State} (h : Holds a log s) {fact : String}
    {value : Value} {trust : Trust} (noting : Noting a s fact value trust) :
    ∃ n, Noted a log fact value n := by
  obtain ⟨t, notes, n, thought, handed, mem, means, _⟩ := noting
  exact ⟨n, t.id, notes, h.notes t notes thought handed, mem, means⟩

/-- What is only supposed was noted as well. -/
theorem supposed_source (ok : Checked a) {log : List Entry} {s : State} (h : Holds a log s) {k : Known}
    (supposed : Supposed a s k) : Source a log k.fact k.value k.inputs := by
  obtain ⟨f, mem, name, _, met, _⟩ := supposed.offered
  obtain ⟨n, noted⟩ := noting_noted h supposed.noting
  exact .noted f (by rw [name]; exact ok.unique mem) met n noted

/-- What the engine learns, other than by a yes, has the evidence it needs. -/
theorem origin_backed (ok : Checked a) {s : State} {k : Known} (h : Holds a (during before e s) s)
    (origin : Origin a e s k) : Backed a (during before e s) k := by
  have took : ∀ {l : List Entry} {x : Entry}, x ≠ .took e → s.out = [] →
      l ++ [x] <+ during before e s → l ++ [x] ++ [.took e] <+ during before e s := by
    intro l x other first sub
    rw [during_first first] at sub ⊢
    exact (sublist_before other sub).append (List.Sublist.refl _)
  cases origin with
  | noted f mem name opens trust noting met soft offered =>
    have find : a.find k.fact = some f := by rw [name]; exact ok.unique mem
    obtain ⟨n, noted⟩ := noting_noted h noting
    refine ⟨fun sure => absurd sure trust, fun confirm => ?_,
      fun heard => .inr (noting_quoted h noting heard), fun g list find' how => ?_,
      fun g find' closed _ => ?_, .noted f find met n noted, by simp [soft]⟩
    · rw [isConfirm_of find] at confirm
      unfold Fact.open at opens
      unfold Fact.confirms at confirm
      split at opens <;> simp_all
    · rw [find] at find'; cases find'
      exact h.chosen ok mem how (offered list how)
    · rw [find] at find'; cases find'
      rw [opens] at closed; cases closed
  | found r mem name first event real f how work trust firm inputs =>
    subst event
    have kind : ∃ w, f.how = .run w := by
      unfold Fact.work at work
      split at work
      · rename_i w how; exact ⟨w, how⟩
      · cases work
    obtain ⟨w, kind⟩ := kind
    have ran : [.did (.run r.id k.fact r.inputs), .took (.ran r.id (.ok k.value))]
        <+ during before (.ran r.id (.ok k.value)) s := by
      rw [name]
      exact took (l := []) (by simp) first (List.singleton_sublist.mpr (h.runs r mem))
    have act : a.isAct k.fact = f.acts := by simp [Agent.isAct, how]
    refine ⟨fun _ => .found r.id r.inputs ran, fun confirm => ?_, by simp [trust], fun g list find' pick => ?_,
      fun _ _ _ _ => trust, ?_, by rw [act, firm]; exact id⟩
    · rw [isConfirm_of how] at confirm
      simp [Fact.confirms, kind] at confirm
    · rw [how] at find'; cases find'
      rw [kind] at pick; cases pick
    · cases acts : f.acts with
      | true => exact .done (act.trans acts)
      | false => exact .found r.id (by rw [inputs acts]; exact ran)
  | told t mem saying line first event f words found how inputs trust soft =>
    subst event
    have heard : [.did (.say t.id (fill words t.inputs)), .took (.heard t.id)]
        <+ during before (.heard t.id) s := by
      obtain ⟨g, l, find, spoken, _, text, said, _⟩ := h.talk t mem saying _ line
      rw [found] at find; cases find
      have : l = words := by simpa [Fact.spoken, how] using spoken.symm
      subst this
      rw [← text]
      exact took (l := []) (by simp) first (List.singleton_sublist.mpr said)
    refine ⟨fun _ => .told f words t.id t.inputs found how heard, fun confirm => ?_, by simp [trust],
      fun g list find' pick => ?_, fun _ _ _ _ => trust,
      .told words t.id (by rw [inputs]; exact heard), by simp [soft]⟩
    · rw [isConfirm_of found] at confirm
      simp [Fact.confirms, how] at confirm
    · rw [found] at find'; cases find'
      rw [how] at pick; cases pick
  | given f found how event trust soft =>
    subst event
    refine ⟨fun _ => .given (by simp [during]), fun confirm => ?_, by simp [trust], fun g list find' pick => ?_,
      fun _ _ _ _ => trust, .given f found how (by simp [during]), by simp [soft]⟩
    · rw [isConfirm_of found] at confirm
      simp [Fact.confirms, how] at confirm
    · rw [found] at find'; cases find'
      rw [how] at pick; cases pick

/-- A yes has the evidence it needs. It only passes for verified if it came from a button. -/
theorem granted_backed {log : List Entry} {q : Question} {k : Known} {words : String} {heard : Event}
    (yes : Agreed a log q.fact q.inputs) (sure : k.trust = .verified → Pressed a log q.fact q.inputs)
    (put : Asked a q.fact q.inputs q.turn words q.text heard) (fact : k.fact = q.fact)
    (inputs : k.inputs = q.inputs) (soft : k.firm = false) : Backed a log k := by
  obtain ⟨f, line, button, find, how, _⟩ := put
  rw [← fact] at find
  refine ⟨fun verified => .pressed q.inputs (by rw [fact]; exact sure verified),
    fun _ => ⟨soft, by rw [fact, inputs]; exact yes⟩,
    fun _ => .inl (by rw [isConfirm_of find]; simp [Fact.confirms, how]), fun g list find' pick => ?_,
    fun g find' _ plain => ?_, .agreed (by rw [fact, inputs]; exact yes), by simp [soft]⟩
  · rw [find] at find'; cases find'
    rw [how] at pick; cases pick
  · rw [find] at find'; cases find'
    simp [Fact.confirms, how] at plain

/-- What application code is handed is justified by the log. -/
theorem launch_handed (ok : Checked a) {s : State} {f : Fact} {inputs : List Input} {log : List Entry}
    (h : Holds a log s) (find : a.find f.name = some f)
    (met : f.metBy inputs = true)
    (real : ∀ i ∈ inputs, ∃ k, (k ∈ s.known ∨ Supposed a s k)
      ∧ k.fact = i.fact ∧ k.value = i.value ∧ k.trust = i.trust)
    (acts : f.acts = true → inputs = agreed a s.known (f.gather s.known)
      ∧ (∀ x ∈ s.runs, x.fact = f.name → x.aside = true ∨ x.late = true)
      ∧ ∀ x ∈ s.failures, x.fact = f.name → x.broke = false) :
    Handed a log f.name inputs where
  met := ⟨f, find, met⟩
  sure i hi verified := by
    obtain ⟨k, hk, fact, value, trust⟩ := real i hi
    rw [verified] at trust
    rw [← fact, ← value]
    rcases hk with hk | supposed
    · exact (h.known k hk).sure trust
    · exact absurd trust supposed.low
  said i hi heard := by
    obtain ⟨k, hk, fact, value, trust⟩ := real i hi
    rw [heard] at trust
    rw [← fact, ← value]
    rcases hk with hk | supposed
    · exact (h.known k hk).said trust
    · exact .inr (noting_quoted h supposed.noting trust)
  yes act yes hy confirm := by
    rw [isAct_of find] at act
    obtain ⟨rfl, _⟩ := acts act
    obtain ⟨k, hk, looked, fact, _, _⟩ := mem_gather (agreed_sub hy)
    obtain ⟨soft, agreed⟩ := (h.known k hk).yes (by rw [fact]; exact confirm)
    refine ⟨k.inputs, by rw [← fact]; exact agreed, fun i hi => ?_⟩
    rcases agreed_covers hy confirm hi with same | ⟨k', looked', x, hx, name⟩
    · exact .inl same
    · rw [looked] at looked'; cases looked'
      refine .inr ⟨x, hx, name, ?_⟩
      obtain ⟨y, found, same⟩ := look_inputs looked soft x hx
      obtain ⟨z, _, here, _, value, _⟩ := mem_gather (agreed_sub hi)
      have := alive_find here
      rw [name, this] at found
      cases found
      rw [← value, same]
  pick i hi g list find' how := by
    obtain ⟨k, hk, fact, value, _⟩ := real i hi
    rw [← value]
    rcases hk with hk | supposed
    · exact (h.known k hk).pick g list (by rw [fact]; exact find') how
    · obtain ⟨f', mem, name, _, _, offered⟩ := supposed.offered
      have : a.find i.fact = some f' := by rw [← fact, name]; exact ok.unique mem
      rw [this] at find'; cases find'
      exact h.chosen ok mem how (offered list how)
  clear act id inputs' mem := by
    have act' := act
    rw [isAct_of find] at act
    obtain ⟨_, idle, unbroken⟩ := acts act
    rcases h.started id f.name inputs' mem act' with done | ⟨r, hr, _, fact, real, late⟩ | ⟨x, hx, _, fact, broke⟩
    · exact done
    · rcases idle r hr fact with h | h
      · rw [real] at h; cases h
      · rw [late] at h; cases h
    · rw [unbroken x hx fact] at broke; cases broke

/-- Starting application code keeps the notebook honest. -/
theorem launch_holds {s : State} {f : Fact} {r : Run} {known : List Known}
    (h : Holds a (during before e s) s) (handed : Handed a (during before e s) f.name r.inputs)
    (find : a.find f.name = some f) (id : r.id = s.nextId) (name : r.fact = f.name)
    (new : r.late = false) (real : f.acts = true → r.aside = false)
    (sub : ∀ k ∈ known, k ∈ s.known) :
    let t := { s with nextId := s.nextId + 1, runs := s.runs ++ [r], known := known
                      out := s.out ++ [.run r.id f.name r.inputs] }
    Holds a (during before e t) t := by
  dsimp only
  have grow : ∀ t : State, t.out = s.out ++ [.run r.id f.name r.inputs] →
      during before e t = during before e s ++ [.did (.run r.id f.name r.inputs)] := by
    intro t out; unfold during; rw [out]; exact during_did _ _ _ _
  rw [grow _ rfl]
  generalize during before e s = log at h handed
  have more : log <+ log ++ [.did (.run r.id f.name r.inputs)] := List.sublist_append_left _ _
  have mem : ∀ {id fact inputs}, .did (.run id fact inputs) ∈ log ++ [.did (.run r.id f.name r.inputs)] →
      .did (.run id fact inputs) ∈ log ∨ id = r.id ∧ fact = f.name ∧ inputs = r.inputs := by
    intro id fact inputs hx
    rcases List.mem_append.mp hx with hx | hx
    · exact .inl hx
    · right; simpa using hx
  have older : ∀ {fact inputs}, .did (.run r.id fact inputs) ∉ log := by
    intro fact inputs hx
    have := h.fresh _ _ _ hx
    omega
  constructor
  case talk => exact fun t ht saying name line => (h.talk t ht saying name line).mono more
  case theirs =>
    intro t ht who
    obtain ⟨heard, id, said⟩ := h.theirs t ht who
    refine ⟨heard, Nat.lt_succ_of_lt id, fun real => ?_⟩
    obtain ⟨text, seen, said⟩ := said real
    exact ⟨text, seen, more.subset said⟩
  case question => exact fun q hq => (h.question q hq).mono more
  case thought => exact fun t q ht hq => (h.thought t q ht hq).mono more
  case notes => exact fun t notes ht hn => more.subset (h.notes t notes ht hn)
  case known => exact fun k hk => (h.known k (sub k hk)).mono more
  case runs =>
    intro x hx
    rcases List.mem_append.mp hx with hx | hx
    · exact more.subset (h.runs x hx)
    · rw [List.mem_singleton.mp hx, name]; simp
  case failures =>
    intro x hx
    obtain ⟨inputs, h⟩ := h.failures x hx
    exact ⟨inputs, more.subset h⟩
  case fresh =>
    intro i fact inputs hx
    rcases mem hx with hx | ⟨rfl, _, _⟩
    · exact Nat.lt_succ_of_lt (h.fresh i fact inputs hx)
    · rw [id]; exact Nat.lt_succ_self _
  case single =>
    intro i fact fact' inputs inputs' hx hy
    rcases mem hx with hx | ⟨rfl, rfl, _⟩ <;> rcases mem hy with hy | ⟨same, rfl, _⟩
    · exact h.single i fact fact' _ _ hx hy
    · subst same; exact absurd hx older
    · exact absurd hy older
    · rfl
  case started =>
    intro i fact inputs hx act
    rcases mem hx with hx | ⟨rfl, rfl, rfl⟩
    · rcases h.started i fact inputs hx act with ⟨o, clear, h⟩ | ⟨x, hx, h⟩ | h
      · exact .inl ⟨o, clear, h.trans more⟩
      · exact .inr (.inl ⟨x, List.mem_append.mpr (.inl hx), h⟩)
      · exact .inr (.inr h)
    · rw [isAct_of find] at act
      exact .inr (.inl ⟨r, by simp, rfl, name, real act, new⟩)
  case past => exact h.past.snoc handed

/-- **Every change keeps the notebook honest.** -/
theorem change_holds (ok : Checked a) {n : Nat} {s t : State}
    (h : Holds a (during before e s) s) (c : Change a e n s t) : Holds a (during before e t) t := by
  have trans : ∀ {l : List Entry} {x : Entry}, x ≠ .took e → s.out = [] →
      l ++ [x] <+ during before e s → l ++ [x] ++ [.took e] <+ during before e s := by
    intro l x other first sub
    rw [during_first first] at sub ⊢
    exact (sublist_before other sub).append (List.Sublist.refl _)
  have grown : ∀ x, (∀ id fact inputs, x ≠ .run id fact inputs) →
      Holds a (during before e { s with out := s.out ++ [x] }) s := by
    intro x other
    unfold during
    dsimp only
    rw [during_did]
    exact h.did _ (by simpa using other)
  cases c with
  | other same =>
    unfold during
    rw [same.out]
    exact h.same same
  | signal _ x minor =>
    exact (grown x (by rintro _ _ _ rfl; cases minor)).outs _
  | number _ n more =>
    exact h.less rfl (fun _ hq => hq)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl, rfl, rfl⟩) (fun x _ hx hn => ⟨x, hx, hn, rfl⟩) (fun _ hk => hk) rfl rfl more
  | person _ b first last =>
    exact h.less rfl (fun _ hq => hq)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl, rfl, rfl⟩) (fun x _ hx hn => ⟨x, hx, hn, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | say _ x silent ours id exact_ =>
    have g := grown (.say x.id x.text) (by simp)
    -- It is ours, so it answers nothing.
    have wide : ∀ {turn : Nat} {words : String}, Answers (during before e
          { s with out := s.out ++ [.say x.id x.text] }) s.talk turn words →
        Answers (during before e { s with out := s.out ++ [.say x.id x.text] }) (s.talk ++ [x]) turn
          words := by
      intro turn words after u hu yes
      rcases List.mem_append.mp hu with hu | hu
      · exact after u hu yes
      · rw [List.mem_singleton.mp hu] at yes
        simp [Turn.answers, ours] at yes
    exact {
      talk := by
        intro y hy saying name line
        rcases List.mem_append.mp hy with hy | hy
        · obtain ⟨f, l, find, spoken, core, text, said, after⟩ := g.talk y hy saying name line
          exact ⟨f, l, find, spoken, core, text, said, wide after⟩
        · rw [List.mem_singleton.mp hy] at line ⊢
          obtain ⟨f, l, find, spoken, text, core⟩ := exact_ name line
          refine ⟨f, l, find, spoken, core, text, by simp [during], wide ?_⟩
          -- Whatever they have said so far came before it.
          intro u hu yes
          simp only [Turn.answers, Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq] at yes
          have := (h.theirs u hu yes.1.1.1).2.1
          omega
      theirs := by
        intro y hy who
        rcases List.mem_append.mp hy with hy | hy
        · exact g.theirs y hy who
        · rw [List.mem_singleton.mp hy, ours] at who; cases who
      question := by
        intro q hq
        obtain ⟨words, heard, put, sub, after⟩ := g.question q hq
        exact ⟨words, heard, put, sub, wide after⟩
      thought := by
        intro y q hy hq
        obtain ⟨spoken, words, heard, prompt, parts, put, after, rest⟩ := g.thought y q hy hq
        exact ⟨spoken, words, heard, prompt, parts, put, wide after, rest⟩
      notes := g.notes, known := g.known, runs := g.runs
      failures := g.failures, fresh := g.fresh, single := g.single, started := g.started
      past := g.past }
  | voice _ id text silent => exact (grown (.say id text) (by simp)).outs _
  | talk _ ts old theirs =>
    -- What is new among the person's words has just come in.
    have theirs : ∀ u ∈ ts, u.who = .person → u ∈ s.talk ∨ (u.hearing = .heard ∧ u.id < s.nextId
        ∧ (u.plain.isEmpty = false → s.out = [] ∧ e = .said u.text u.plain u.seen)) := by
      intro u hu who
      rcases theirs u hu who with old | ⟨x, hx, who, saying⟩ | new
      · exact .inl old
      · rw [(h.theirs x hx who).1] at saying; cases saying
      · exact .inr new
    have wide : ∀ {turn : Nat} {words : String}, Answers (during before e s) s.talk turn words →
        (s.out = [] → .did (.say turn words) ∈ before) →
        Answers (during before e s) ts turn words := by
      intro turn words after early u hu yes
      have yes' := yes
      simp only [Turn.answers, Bool.and_eq_true, beq_iff_eq, Bool.not_eq_true'] at yes'
      rcases theirs u hu yes'.1.1.1 with old | ⟨_, _, new⟩
      · exact after u old yes
      · obtain ⟨first, event⟩ := new yes'.1.1.2
        refine ⟨u.plain, u.seen, yes'.1.1.2, ?_⟩
        rw [during_first first, event]
        exact (List.singleton_sublist.mpr (early first)).append (List.Sublist.refl _)
    exact {
      talk := by
        intro y hy saying name line
        rcases old y hy saying with none | hy
        · rw [none] at line; cases line
        · obtain ⟨f, l, find, spoken, core, text, said, after⟩ := h.talk y hy saying name line
          refine ⟨f, l, find, spoken, core, text, said, wide after fun first => ?_⟩
          rw [during_first first] at said
          simpa using said
      theirs := by
        intro u hu who
        rcases theirs u hu who with old | ⟨hearing, id, new⟩
        · exact h.theirs u old who
        · refine ⟨hearing, id, fun real => ⟨u.text, u.seen, ?_⟩⟩
          rw [← (new real).2]; simp [during]
      question := by
        intro q hq
        obtain ⟨words, heard, put, sub, after⟩ := h.question q hq
        refine ⟨words, heard, put, sub, wide after fun first => ?_⟩
        rw [during_first first] at sub
        have := sub.subset (a := .did (.say q.turn words)) (by simp)
        simpa using this
      thought := by
        intro y q hy hq
        obtain ⟨spoken, words, heard, prompt, parts, put, after, sub, rest⟩ := h.thought y q hy hq
        refine ⟨spoken, words, heard, prompt, parts, put, wide after fun first => ?_, sub, rest⟩
        rw [during_first first] at sub
        have := sub.subset (a := .did (.say q.turn words)) (by simp)
        simpa using this
      notes := h.notes, known := h.known, runs := h.runs
      failures := h.failures
      fresh := h.fresh, single := h.single, started := h.started, past := h.past }
  | launch _ f r known read find id name new met own real acts looks =>
    have real : ∀ i ∈ r.inputs, ∃ k, (k ∈ s.known ∨ Supposed a s k)
        ∧ k.fact = i.fact ∧ k.value = i.value ∧ k.trust = i.trust := by
      intro i hi
      obtain ⟨k, here, value, trust⟩ := real i hi
      rcases own k (look_mem here).1 with ⟨x, hx, fact', value', trust', _⟩ | supposed
      · exact ⟨x, .inl hx, fact'.trans (look_mem here).2, value'.trans value, trust'.trans trust⟩
      · exact ⟨k, .inr supposed, (look_mem here).2, value, trust⟩
    have g := launch_handed ok h find met real fun act => ⟨(acts act).2.1, (acts act).2.2.2⟩
    exact launch_holds h g find id name new (fun act => (acts act).1) fun k hk => by
      cases act : f.acts with
      | true =>
        obtain ⟨_, _, rfl, _⟩ := acts act
        exact (forget_mem hk).1
      | false => rw [looks act] at hk; exact hk
  | runs _ runs failures old named kept stuck =>
    have answered : ∀ {id fact inputs}, .did (.run id fact inputs) ∈ during before e s →
        (s.out = [] ∧ ∃ o, e = .ran id o ∧ o.unclear = false) →
        ∃ o, o.unclear = false ∧
          [.did (.run id fact inputs), .took (.ran id o)] <+ during before e s := by
      rintro id fact inputs mem ⟨first, o, rfl, clear⟩
      exact ⟨o, clear, trans (l := []) (by simp) first (List.singleton_sublist.mpr mem)⟩
    have ran : ∀ x ∈ failures, ∃ inputs, .did (.run x.id x.fact inputs) ∈ during before e s := by
      intro x hx
      rcases named x hx with ⟨y, hy, id, fact⟩ | ⟨r, hr, id, fact⟩
      · rw [← id, ← fact]; exact h.failures y hy
      · rw [← id, ← fact]; exact ⟨_, h.runs r hr⟩
    exact {
      talk := h.talk, theirs := h.theirs, question := h.question, thought := h.thought
      notes := h.notes, known := h.known, fresh := h.fresh, single := h.single, past := h.past
      runs := by
        intro r hr
        obtain ⟨x, hx, id, fact, inputs⟩ := old r hr
        rw [← id, ← fact, ← inputs]
        exact h.runs x hx
      failures := ran
      started := by
        intro id fact inputs mem act
        have same : ∀ x ∈ failures, x.id = id → x.fact = fact := by
          rintro x hx rfl
          obtain ⟨inputs', other⟩ := ran x hx
          exact h.single _ _ _ _ _ other mem
        rcases h.started id fact inputs mem act with done | ⟨r, hr, rfl, rfl, real, late⟩ | ⟨x, hx, rfl, rfl, broke⟩
        · exact .inl done
        · rcases kept r hr real late act with ⟨x, hx, rest⟩ | ⟨x, hx, id, broke⟩ | clear
          · exact .inr (.inl ⟨x, hx, rest⟩)
          · exact .inr (.inr ⟨x, hx, id, same x hx id, broke⟩)
          · exact .inl (answered mem clear)
        · rcases stuck x hx broke with ⟨y, hy, id, broke⟩ | clear
          · exact .inr (.inr ⟨y, hy, id, same y hy id, broke⟩)
          · exact .inl (answered mem clear) }
  | learn _ k origin => exact h.learn (origin_backed ok h origin)
  | forget _ keep =>
    exact h.less rfl (fun _ hq => hq)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl, rfl, rfl⟩) (fun x _ hx hn => ⟨x, hx, hn, rfl⟩) (fun _ hk => (List.mem_filter.mp hk).1) rfl rfl
      (Nat.le_refl _)
  | retire _ facts =>
    exact {
      talk := h.talk, theirs := h.theirs, question := h.question, thought := h.thought
      notes := h.notes, runs := h.runs, failures := h.failures, fresh := h.fresh, single := h.single
      started := h.started, past := h.past
      known := by
        intro k hk
        obtain ⟨x, hx, fact, value, trust, inputs, firm⟩ := retire_mem hk
        have := h.known x hx
        exact ⟨by rw [← trust, ← fact, ← value]; exact this.sure,
          by rw [← fact, ← firm, ← inputs]; exact this.yes,
          by rw [← trust, ← fact, ← value]; exact this.said,
          by rw [← fact, ← value]; exact this.pick, by rw [← fact, ← trust]; exact this.closed,
          by rw [← fact, ← value, ← inputs]; exact this.source, by rw [← fact, ← firm]; exact this.firm⟩ }
  | think _ x prompt exchange unread blank question =>
    have g := grown (.think x.id prompt exchange) (by simp)
    exact {
      talk := g.talk, theirs := g.theirs, question := g.question, known := g.known, runs := g.runs
      failures := g.failures, fresh := g.fresh, single := g.single, started := g.started
      past := g.past
      notes := by
        intro y all hy hn
        cases hy; rw [blank] at hn; cases hn
      thought := by
        intro y q hy hq
        cases hy
        obtain ⟨spoken, here, parts, some_, rfl, from_⟩ := question q hq
        obtain ⟨words, heard, put, sub, after⟩ := h.question q here
        have more : during before e { s with thought := some x, out := s.out ++
              [.think x.id prompt (some { question := q.text, reply := " ".intercalate parts })] }
            = during before e s ++ [asRead x.id prompt q.text parts] := during_did _ _ _ _
        refine ⟨spoken, words, heard, prompt, parts, put, ?_, ?_, by simp [unread], some_, ?_⟩
        · rw [more]; exact after.mono (List.sublist_append_left _ _)
        · rw [more]; exact sub.append (List.Sublist.refl _)
        · intro part hp
          rcases from_ part hp with ⟨u, hu, yes, rfl⟩ | guessed
          · rw [more]
            exact .inl ((after u hu yes).mono (List.sublist_append_left _ _))
          · exact .inr guessed }
  | unthink _ =>
    exact h.less rfl (fun _ hq => hq)
      (by simp) (by simp) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | reopen _ x q thought question =>
    exact {
      talk := h.talk, theirs := h.theirs, thought := h.thought, notes := h.notes, known := h.known
      runs := h.runs, failures := h.failures, fresh := h.fresh, single := h.single
      started := h.started, past := h.past
      question := by
        intro p hp
        cases hp
        obtain ⟨_, words, heard, prompt, parts, put, after, sub, _⟩ := h.thought x q thought question
        exact ⟨words, heard, put, .trans (List.sublist_append_left _ [asRead x.id prompt q.text parts]) sub,
          after⟩ }
  | mind _ x y thought id question reading notes guess =>
    have old : ∀ q, y.question = some q → BeingRead a (during before e s) s.talk x q := by
      intro q hq
      rcases question with same | none
      · exact h.thought x q thought (by rw [← same]; exact hq)
      · rw [none] at hq; cases hq
    exact {
      talk := h.talk, theirs := h.theirs, question := h.question, known := h.known, runs := h.runs
      failures := h.failures, fresh := h.fresh, single := h.single, started := h.started
      past := h.past
      notes := by
        intro z all hz hn
        cases hz
        rcases notes with same | none | ⟨all', here, event⟩
        · rw [id]; exact h.notes x all thought (by rw [← same]; exact hn)
        · rw [none] at hn; cases hn
        · rw [here] at hn; cases hn
          rw [id, ← event]; simp [during]
      thought := by
        intro z q hz hq
        cases hz
        obtain ⟨spoken, words, heard, prompt, parts, put, after, thinks, yes, some_, said⟩ := old q hq
        refine ⟨spoken, words, heard, prompt, parts, put, after, by rw [id]; exact thinks,
          by rw [id, reading]; exact yes, some_, fun part hp => ?_⟩
        rcases said part hp with said | ⟨guessed, rfl⟩
        · exact .inl said
        rcases guess with ⟨same, draft⟩ | ⟨none, said⟩
        · exact .inr ⟨by rw [same]; exact guessed, draft.symm⟩
        -- They have now said what was only a guess.
        obtain ⟨plain, seen, real, event⟩ := said (by rw [hq]; rfl)
        refine .inl ⟨plain, seen, real, ?_⟩
        have other : heard ≠ e := by
          rw [event]; rcases put.heard with rfl | rfl <;> simp
        have early : [.did (.say q.turn words)] ++ [.took heard] <+ before :=
          sublist_early other (.trans (List.sublist_append_left _ [asRead x.id prompt q.text parts])
            thinks)
        unfold during
        rw [← event]
        exact ((List.sublist_append_left _ _).trans early).append
          (List.singleton_sublist.mpr (by simp)) }
  | read _ x reading thought first event unread =>
    subst event
    exact {
      talk := h.talk, theirs := h.theirs, question := h.question, known := h.known, runs := h.runs
      failures := h.failures, fresh := h.fresh, single := h.single, started := h.started
      past := h.past
      notes := by
        intro y all hy hn
        cases hy
        exact h.notes x all thought hn
      thought := by
        intro y q hy hq
        cases hy
        obtain ⟨spoken, words, heard, prompt, parts, put, after, thinks, _, some_, said⟩ :=
          h.thought x q thought hq
        refine ⟨spoken, words, heard, prompt, parts, put, after, thinks, fun yes => ?_, some_, said⟩
        cases yes
        exact trans (l := [_, _]) (by simp [asRead]) first thinks }
  | put _ x q f line button mem saying first event is found how turn inputs =>
    obtain ⟨g, l, find, spoken, core, text, said, after⟩ := h.talk x mem saying _ is
    rw [found] at find; cases find
    have : l = line := by simpa [Fact.spoken, how] using spoken.symm
    subst this
    exact {
      talk := h.talk, theirs := h.theirs, thought := h.thought, notes := h.notes
      known := h.known, runs := h.runs
      failures := h.failures, fresh := h.fresh, single := h.single, started := h.started
      past := h.past
      question := by
        intro p hp
        cases hp
        refine ⟨x.text, e, ⟨f, l, button, found, how, by rw [inputs]; exact text, ?_⟩, ?_,
          by rw [turn]; exact after⟩
        · rw [turn, inputs]
          rcases event with ⟨he, same⟩ | ⟨he, through⟩
          · exact .inl ⟨he, same⟩
          · exact .inr ⟨he, by rw [← core]; exact through⟩
        · rw [turn]
          exact trans (l := []) (by simp) first (List.singleton_sublist.mpr said) }
  | unask _ =>
    exact h.less rfl (by simp)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl, rfl, rfl⟩) (fun x _ hx hn => ⟨x, hx, hn, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | pressed _ q k question event fact inputs trust soft =>
    subst event
    obtain ⟨words, heard, put, sub, _⟩ := h.question q question
    have yes : Pressed a (during before (.pressed true q.turn) s) q.fact q.inputs := by
      refine ⟨q.turn, words, q.text, heard, put, ?_⟩
      have other : heard ≠ .pressed true q.turn := by rcases put.heard with rfl | rfl <;> simp
      have early : [.did (.say q.turn words)] ++ [.took heard] <+ before := sublist_early other sub
      exact early.append (List.singleton_sublist.mpr (by simp))
    exact (h.learn (granted_backed (.inl yes) (fun _ => yes) put fact inputs soft)).less rfl (by simp)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl, rfl, rfl⟩) (fun x _ hx hn => ⟨x, hx, hn, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | agreed _ x q k thought question yes sure fact inputs trust soft =>
    obtain ⟨spoken, words, heard, prompt, parts, put, _, _, sub, some_, said⟩ :=
      h.thought x q thought question
    have yes : Agreed a (during before e s) q.fact q.inputs :=
      .inr ⟨spoken, q.turn, words, q.text, heard, x.id, prompt, parts, put, sub yes, some_,
        fun part hp => (said part hp).resolve_right (by simp [sure])⟩
    exact (h.learn (granted_backed yes (by simp [trust]) put fact inputs soft)).less rfl (by simp)
      (by intro y p hy hp; cases hy; cases hp)
      (by intro y all hy hn; cases hy; exact ⟨x, thought, hn, rfl⟩) (fun _ hk => hk) rfl rfl
      (Nat.le_refl _)

end Penny
