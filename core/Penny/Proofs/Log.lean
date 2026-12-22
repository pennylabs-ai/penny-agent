import Penny.Step

/-!
# What can be seen of a conversation

The guarantees are about the log: the events that came in and the effects that went out, in order.
That is all an auditor would have. `a <+ log` says that the entries `a` are in the log in this
order, with anything in between.
-/

namespace Penny

open scoped List

inductive Entry
  /-- This came in. -/
  | took (event : Event)
  /-- This went out. -/
  | did (effect : Effect)

/-- One step, and what it adds to the log. -/
def playOne (a : Agent) (sofar : State × List Entry) (x : Time × Event) : State × List Entry :=
  let s := step a x.1 x.2 sofar.1
  (s, sofar.2 ++ .took x.2 :: s.out.map .did)

/-- A whole conversation: any events at all, at any times. -/
def play (a : Agent) (events : List (Time × Event)) : State × List Entry :=
  events.foldl (playOne a) ({}, [])

/-- Every entry of the log is justified by what came before it. -/
def Past (P : List Entry → Entry → Prop) (log : List Entry) : Prop :=
  ∀ before x, before ++ [x] <+: log → P before x

theorem Past.nil {P : List Entry → Entry → Prop} : Past P [] := by
  intro before x h
  simp at h

theorem Past.snoc {P : List Entry → Entry → Prop} {log : List Entry} {x : Entry}
    (h : Past P log) (hx : P log x) : Past P (log ++ [x]) := by
  intro before y hy
  rcases List.prefix_concat_iff.mp hy with same | hy
  · obtain ⟨rfl, rfl⟩ := List.append_inj' same rfl |>.imp id List.singleton_inj.mp
    exact hx
  · exact h _ _ hy

/-- If the last entry of `l` came in earlier than `e`, all of `l` did. -/
theorem sublist_early {l log : List Entry} {e y : Event} {out : List Effect} (other : y ≠ e)
    (h : l ++ [.took y] <+ log ++ .took e :: out.map .did) : l ++ [.took y] <+ log := by
  obtain ⟨l₁, l₂, eq, h₁, h₂⟩ := List.sublist_append_iff.mp h
  rcases List.eq_nil_or_concat l₂ with rfl | ⟨front, last, rfl⟩
  · simpa [eq] using h₁
  · rw [List.concat_eq_append, ← List.append_assoc] at eq
    obtain ⟨_, same⟩ := List.append_inj' eq rfl
    have same := List.singleton_inj.mp same
    subst same
    have := h₂.subset (a := .took y) (by simp)
    simp [other] at this

end Penny
