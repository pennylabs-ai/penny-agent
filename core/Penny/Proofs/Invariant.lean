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
theorem Holds.less {log : List Entry} {s t : State} (h : Holds a log s)
    (talk : ∀ x ∈ t.talk, x.hearing = .saying → x.line = none ∨ x ∈ s.talk)
    (question : ∀ q, t.question = some q → ∃ p, s.question = some p ∧ q.like p)
    (thought : ∀ x q, t.thought = some x → x.question = some q →
      ∃ y, s.thought = some y ∧ y.question = some q ∧ x.id = y.id ∧ x.reading = y.reading)
    (known : ∀ k ∈ t.known, k ∈ s.known) (runs : t.runs = s.runs) (failures : t.failures = s.failures)
    (nextId : s.nextId ≤ t.nextId) : Holds a log t where
  talk x hx saying name line := by
    rcases talk x hx saying with none | hx
    · rw [none] at line; cases line
    · exact h.talk x hx saying name line
  question q hq := by
    obtain ⟨p, hp, like⟩ := question q hq
    obtain ⟨asked, put, sub⟩ := h.question p hp
    exact ⟨asked, by rw [like.turn, like.text, like.fact, like.inputs]; exact put, sub⟩
  thought x q hx hq := by
    obtain ⟨y, hy, hq, id, reading⟩ := thought x q hx hq
    rw [id, reading]
    exact h.thought y q hy hq
  known k hk := h.known k (known k hk)
  runs := by rw [runs]; exact h.runs
  failures := by rw [failures]; exact h.failures
  fresh id fact inputs hx := Nat.lt_of_lt_of_le (h.fresh id fact inputs hx) nextId
  single := h.single
  started := by rw [runs, failures]; exact h.started
  past := h.past

theorem Holds.same {log : List Entry} {s t : State} (h : Holds a log s) (same : Same s t) :
    Holds a log t :=
  h.less (by rw [same.talk]; exact fun x hx _ => .inr hx)
    (by rw [same.question]; exact fun q hq => ⟨q, hq, {}⟩)
    (by rw [same.thought]; exact fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩)
    (by rw [same.known]; exact fun k hk => hk) same.runs same.failures
    (Nat.le_of_eq same.nextId.symm)

theorem Holds.outs {log : List Entry} {s : State} (h : Holds a log s) (out : List Effect) :
    Holds a log { s with out := out } where
  talk := h.talk
  question := h.question
  thought := h.thought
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
  question := h.question
  thought := h.thought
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

/-- What the engine learns, other than by a yes, has the evidence it needs. -/
theorem origin_backed (ok : Checked a) {s : State} {k : Known} (h : Holds a (during before e s) s)
    (origin : Origin a e s k) : Backed a (during before e s) k := by
  have took : ∀ {l : List Entry} {x : Entry}, x ≠ .took e → s.out = [] →
      l ++ [x] <+ during before e s → l ++ [x] ++ [.took e] <+ during before e s := by
    intro l x other first sub
    rw [during_first first] at sub ⊢
    exact (sublist_before other sub).append (List.Sublist.refl _)
  cases origin with
  | noted f mem name opens trust offered =>
    have find : a.find k.fact = some f := by rw [name]; exact ok.unique mem
    refine ⟨fun sure => absurd sure trust, fun confirm => ?_, fun g list find' how => ?_,
      fun g find' closed _ => ?_⟩
    · rw [isConfirm_of find] at confirm
      unfold Fact.open at opens
      unfold Fact.confirms at confirm
      split at opens <;> simp_all
    · rw [find] at find'; cases find'
      exact h.chosen ok mem how (offered list how)
    · rw [find] at find'; cases find'
      rw [opens] at closed; cases closed
  | found r mem name first event real f how work trust =>
    subst event
    have kind : ∃ w, f.how = .run w := by
      unfold Fact.work at work
      split at work
      · rename_i w how; exact ⟨w, how⟩
      · cases work
    obtain ⟨w, kind⟩ := kind
    refine ⟨fun _ => .found r.id r.inputs ?_, fun confirm => ?_, fun g list find' pick => ?_,
      fun _ _ _ _ => trust⟩
    · rw [name]
      exact took (l := []) (by simp) first (List.singleton_sublist.mpr (h.runs r mem))
    · rw [isConfirm_of how] at confirm
      simp [Fact.confirms, kind] at confirm
    · rw [how] at find'; cases find'
      rw [kind] at pick; cases pick
  | told t mem saying line first event f words found how inputs trust =>
    subst event
    refine ⟨fun _ => ?_, fun confirm => ?_, fun g list find' pick => ?_, fun _ _ _ _ => trust⟩
    · obtain ⟨g, l, find, spoken, _, text, said⟩ := h.talk t mem saying _ line
      rw [found] at find; cases find
      have : l = words := by simpa [Fact.spoken, how] using spoken.symm
      subst this
      refine .told f l t.id t.inputs found how ?_
      rw [← text]
      exact took (l := []) (by simp) first (List.singleton_sublist.mpr said)
    · rw [isConfirm_of found] at confirm
      simp [Fact.confirms, how] at confirm
    · rw [found] at find'; cases find'
      rw [how] at pick; cases pick
  | given f found how event trust =>
    subst event
    refine ⟨fun _ => .given (by simp [during]), fun confirm => ?_, fun g list find' pick => ?_,
      fun _ _ _ _ => trust⟩
    · rw [isConfirm_of found] at confirm
      simp [Fact.confirms, how] at confirm
    · rw [found] at find'; cases find'
      rw [how] at pick; cases pick

/-- A yes has the evidence it needs. -/
theorem granted_backed {log : List Entry} {s : State} {q : Question} {k : Known}
    (_ : Holds a log s) (yes : Agreed a log q.fact q.inputs)
    (put : ∃ asked, Asked a q.fact q.inputs q.turn q.text asked) (fact : k.fact = q.fact)
    (inputs : k.inputs = q.inputs) (soft : k.firm = false) : Backed a log k := by
  obtain ⟨_, f, line, button, _, find, how, _⟩ := put
  rw [← fact] at find
  refine ⟨fun _ => .agreed q.inputs (by rw [fact]; exact yes),
    fun _ => ⟨soft, by rw [fact, inputs]; exact yes⟩, fun g list find' pick => ?_,
    fun g find' _ plain => ?_⟩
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
    · obtain ⟨f', mem, name, offered⟩ := supposed.offered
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
  case talk =>
    intro t ht saying name line
    obtain ⟨g, l, found, spoken, core, text, said⟩ := h.talk t ht saying name line
    exact ⟨g, l, found, spoken, core, text, more.subset said⟩
  case question =>
    intro q hq
    obtain ⟨asked, put, h⟩ := h.question q hq
    exact ⟨asked, put, h.trans more⟩
  case thought =>
    intro t q ht hq
    obtain ⟨spoken, asked, prompt, reply, put, thinks, yes⟩ := h.thought t q ht hq
    exact ⟨spoken, asked, prompt, reply, put, thinks.trans more, fun r => (yes r).trans more⟩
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
    exact h.less (fun _ hx _ => .inr hx) (fun q hq => ⟨q, hq, {}⟩)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩) (fun _ hk => hk) rfl rfl more
  | person _ b first last =>
    exact h.less (fun _ hx _ => .inr hx) (fun q hq => ⟨q, hq, {}⟩)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | say _ x silent exact_ =>
    have g := grown (.say x.id x.text) (by simp)
    exact {
      talk := by
        intro y hy saying name line
        rcases List.mem_append.mp hy with hy | hy
        · exact g.talk y hy saying name line
        · rw [List.mem_singleton.mp hy] at line ⊢
          obtain ⟨f, l, find, spoken, text, core⟩ := exact_ name line
          exact ⟨f, l, find, spoken, core, text, by simp [during]⟩
      question := g.question, thought := g.thought, known := g.known, runs := g.runs
      failures := g.failures, fresh := g.fresh, single := g.single, started := g.started
      past := g.past }
  | voice _ id text silent => exact (grown (.say id text) (by simp)).outs _
  | talk _ ts old =>
    exact h.less old (fun q hq => ⟨q, hq, {}⟩)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | launch _ f r known find id name new met real acts looks =>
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
      talk := h.talk, question := h.question, thought := h.thought, known := h.known
      fresh := h.fresh, single := h.single, past := h.past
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
    exact h.less (fun _ hx _ => .inr hx) (fun q hq => ⟨q, hq, {}⟩)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩) (fun _ hk => (List.mem_filter.mp hk).1) rfl rfl
      (Nat.le_refl _)
  | think _ x prompt exchange unread question =>
    have g := grown (.think x.id prompt exchange) (by simp)
    exact {
      talk := g.talk, question := g.question, known := g.known, runs := g.runs
      failures := g.failures, fresh := g.fresh, single := g.single, started := g.started
      past := g.past
      thought := by
        intro y q hy hq
        cases hy
        obtain ⟨spoken, p, reply, here, like, rfl⟩ := question q hq
        obtain ⟨asked, put, sub⟩ := h.question p here
        refine ⟨spoken, asked, prompt, reply, ?_, ?_, by simp [unread]⟩
        · rw [like.turn, like.text, like.fact, like.inputs]; exact put
        · unfold during
          dsimp only
          rw [during_did]
          exact sub.append (List.Sublist.refl _) }
  | unthink _ =>
    exact h.less (fun _ hx _ => .inr hx) (fun q hq => ⟨q, hq, {}⟩)
      (by simp) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | mind _ x y thought id question reading =>
    refine h.less (fun _ hx _ => .inr hx) (fun q hq => ⟨q, hq, {}⟩) ?_ (fun _ hk => hk) rfl rfl
      (Nat.le_refl _)
    intro z q hz hq
    cases hz
    rcases question with same | none
    · exact ⟨x, thought, by rw [← same]; exact hq, id, reading⟩
    · rw [none] at hq; cases hq
  | read _ x reading thought first event unread =>
    subst event
    exact {
      talk := h.talk, question := h.question, known := h.known, runs := h.runs
      failures := h.failures, fresh := h.fresh, single := h.single, started := h.started
      past := h.past
      thought := by
        intro y q hy hq
        cases hy
        obtain ⟨spoken, asked, prompt, reply, put, thinks, _⟩ := h.thought x q thought hq
        refine ⟨spoken, asked, prompt, reply, put, thinks, fun yes => ?_⟩
        cases yes
        have := trans (by simp) first thinks
        rw [List.append_assoc] at this
        exact this }
  | put _ x q f line button mem saying first event is found how turn inputs =>
    obtain ⟨g, l, find, spoken, core, text, said⟩ := h.talk x mem saying _ is
    rw [found] at find; cases find
    have : l = line := by simpa [Fact.spoken, how] using spoken.symm
    subst this
    exact {
      talk := h.talk, thought := h.thought, known := h.known, runs := h.runs
      failures := h.failures, fresh := h.fresh, single := h.single, started := h.started
      past := h.past
      question := by
        intro p hp
        cases hp
        refine ⟨_, ⟨f, l, button, e, found, how, rfl, ?_⟩, ?_⟩
        · rw [turn, inputs]
          rcases event with ⟨he, same⟩ | ⟨he, through⟩
          · exact .inl ⟨he, same.trans text⟩
          · exact .inr ⟨he, by rw [← core]; exact through⟩
        · rw [turn, inputs, ← text]
          exact trans (l := []) (by simp) first (List.singleton_sublist.mpr said) }
  | replied _ p q question like =>
    refine h.less (fun _ hx _ => .inr hx) ?_ (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩)
      (fun _ hk => hk) rfl rfl (Nat.le_refl _)
    intro x hx
    cases hx
    exact ⟨p, question, like⟩
  | unask _ =>
    exact h.less (fun _ hx _ => .inr hx) (by simp)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | pressed _ q k question event fact inputs trust soft =>
    subst event
    obtain ⟨asked, put, sub⟩ := h.question q question
    have yes : Agreed a (during before (.pressed true q.turn) s) q.fact q.inputs := by
      refine ⟨q.turn, q.text, asked, put, .inl ?_⟩
      obtain ⟨front, heard, rfl, how⟩ := asked_last put
      have other : heard ≠ .pressed true q.turn := by rcases how with rfl | rfl <;> simp
      have := sublist_early other sub
      exact this.append (List.singleton_sublist.mpr (by simp))
    exact (h.learn (granted_backed h yes ⟨asked, put⟩ fact inputs soft)).less (fun _ hx _ => .inr hx) (by simp)
      (fun x q hx hq => ⟨x, hx, hq, rfl, rfl⟩) (fun _ hk => hk) rfl rfl (Nat.le_refl _)
  | agreed _ x q k thought question yes fact inputs trust soft =>
    obtain ⟨spoken, asked, prompt, reply, put, _, sub⟩ := h.thought x q thought question
    have yes : Agreed a (during before e s) q.fact q.inputs :=
      ⟨q.turn, q.text, asked, put, .inr ⟨spoken, x.id, prompt, reply, sub yes⟩⟩
    exact (h.learn (granted_backed h yes ⟨asked, put⟩ fact inputs soft)).less (fun _ hx _ => .inr hx) (by simp)
      (by intro y p hy hp; cases hy; cases hp) (fun _ hk => hk) rfl rfl (Nat.le_refl _)

end Penny
