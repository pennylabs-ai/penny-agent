import Lean

/-!
# The language-neutral middle

`Render.Extract` turns Lean definitions into a `Program`. One file per target language turns a
`Program` into source text. A new language never has to look at Lean's own syntax trees, and this
file is everything it has to cover.

The subset is small on purpose: first-order data, pure functions, no generics, no effects.
-/

namespace Render
open Lean (Name)

/-- Types that every mainstream language can express. -/
inductive Ty
  | bool | nat | int | str | unit
  | list (item : Ty)
  | opt (item : Ty)
  | pair (fst snd : Ty)
  | fn (args : List Ty) (result : Ty)
  | named (name : Name)
deriving Repr, BEq, Inhabited

inductive Lit
  | nat (n : Nat) | str (s : String) | bool (b : Bool)
deriving Repr, BEq, Inhabited

/-- Patterns, tried in order: the first match wins. -/
inductive Pat
  | any
  | var (name : String)
  | lit (value : Lit)
  | succ (pred : Pat)
  | none
  | some (item : Pat)
  | nil
  | cons (head tail : Pat)
  | pair (fst snd : Pat)
  /-- A constructor of a union, or of a plain enumeration when `fields` is empty. -/
  | ctor (type : Name) (ctor : String) (fields : List (String × Pat))
  | record (type : Name) (fields : List (String × Pat))
deriving Repr, BEq, Inhabited

/-- Built-in operations. Each language maps these by hand; the conformance traces test them. -/
inductive Op
  | not | and | or
  | eq (ty : Ty) | ne (ty : Ty) | lt | le
  | add | sub | mul | div | mod | min | max | intSub | intNeg | natToInt
  | strAppend | strIsEmpty | strJoin | strSplit | strContains | strLower | strTrim | strOfNat | strOfInt
  | listAppend | listIsEmpty | listLength | listMap | listFilter | listFilterMap | listFlatMap
  | listAny | listAll | listFind | listFindSome | listTakeWhile | listContains | listFoldl | listReverse
  | listHead | listLast | listTake | listDrop
  | optIsSome | optIsNone | optGetD | optMap | optBind | optOr | optToList
  | fst | snd
deriving Repr, BEq, Inhabited

inductive Ex
  | var (name : String)
  | lit (value : Lit)
  | unit
  | none
  | some (item : Ex)
  | list (items : List Ex)
  | cons (head tail : Ex)
  | pair (fst snd : Ex)
  /-- A structure value with every field given. -/
  | record (type : Name) (fields : List (String × Ex))
  /-- `{ base with … }` -/
  | update (type : Name) (base : Ex) (fields : List (String × Ex))
  /-- A constructor of a union or an enumeration. -/
  | ctor (type : Name) (ctor : String) (fields : List (String × Ex))
  | field (of : Ex) (name : String)
  /-- A reference to a generated function or constant. -/
  | ref (name : Name)
  | call (fn : Name) (args : List Ex)
  | apply (fn : Ex) (args : List Ex)
  | op (op : Op) (args : List Ex)
  | lam (params : List (String × Ty)) (body : Ex) (result : Ty)
  | ite (cond yes no : Ex)
  /-- `let name : type := value; body`, where `body : result`. -/
  | bind (name : String) (type : Ty) (value body : Ex) (result : Ty)
  /-- `match scrutinees with | arms`, where every arm has type `result`. -/
  | cases (scrutinees : List (Ex × Ty)) (arms : List (List Pat × Ex)) (result : Ty)
deriving Repr, BEq, Inhabited

structure Field where
  name : String
  type : Ty
  doc : Option String := none
  /-- The default written in the Lean structure, if there is one. -/
  default : Option Ex := none
deriving Repr, Inhabited

structure Ctor where
  name : String
  doc : Option String := none
  fields : List Field := []
deriving Repr, Inhabited

inductive Decl
  | alias (name : Name) (doc : Option String) (type : Ty)
  | enum (name : Name) (doc : Option String) (ctors : List Ctor)
  | record (name : Name) (doc : Option String) (fields : List Field)
  | union (name : Name) (doc : Option String) (ctors : List Ctor)
  | const (name : Name) (doc : Option String) (type : Ty) (value : Ex)
  | func (name : Name) (doc : Option String) (params : List (String × Ty)) (result : Ty) (body : Ex)
deriving Repr, Inhabited

def Decl.name : Decl → Name
  | .alias n .. | .enum n .. | .record n .. | .union n .. | .const n .. | .func n .. => n

/-- Types first, then functions, both in dependency order. -/
structure Program where
  types : List Decl
  functions : List Decl
deriving Repr, Inhabited

mutual
/-- How often the variable `x` occurs. Names are unique per function, so there is no capture. -/
partial def Ex.count (x : String) : Ex → Nat
  | .var n => if n == x then 1 else 0
  | .lit _ | .unit | .none | .ref _ => 0
  | .some e | .field e _ => e.count x
  | .list es | .call _ es | .op _ es => countAll x es
  | .cons a b | .pair a b => a.count x + b.count x
  | .record _ fs | .ctor _ _ fs => countAll x (fs.map (·.2))
  | .update _ b fs => b.count x + countAll x (fs.map (·.2))
  | .apply f es => f.count x + countAll x es
  | .lam _ b _ => b.count x
  | .ite c a b => c.count x + a.count x + b.count x
  | .bind _ _ v b _ => v.count x + b.count x
  | .cases ss arms _ => countAll x (ss.map (·.1)) + countAll x (arms.map (·.2))

partial def countAll (x : String) (es : List Ex) : Nat :=
  es.foldl (fun n e => n + e.count x) 0
end

/-- Needs statements rather than a single expression. -/
def Ex.isStatement : Ex → Bool
  | .bind .. | .cases .. => true
  | .ite _ a b => a.isStatement || b.isStatement
  | _ => false

/-- The type of an expression that `isStatement`. -/
partial def Ex.statementType : Ex → Ty
  | .bind _ _ _ _ t | .cases _ _ t => t
  | .ite _ a b => if a.isStatement then a.statementType else b.statementType
  | _ => .unit

private abbrev Binding := String × Ty × Ex

private def wrap (bs : List Binding) (e : Ex) (result : Ty) : Ex :=
  bs.foldr (fun (n, t, v) b => .bind n t v b result) e

/-- Moves every `bind` and `cases` that sits inside an expression out to a named binding just before
it, so that a target language needs neither an expression-level `match` nor immediately-invoked
functions. The core is pure and total, so evaluating a binding earlier cannot change a result. -/
partial def Ex.hoist (result : Ty) (e : Ex) : Ex :=
  (tail result e |>.run 0).1
where
  tail (result : Ty) (e : Ex) : StateM Nat Ex := do
    match e with
    | .bind n t v b r => return .bind n t (← tail t v) (← tail r b) r
    | .cases ss arms r =>
      let (ss', bs) ← many (ss.map (·.1))
      let arms ← arms.mapM fun (ps, b) => return (ps, ← tail r b)
      return wrap bs (.cases (ss'.zip (ss.map (·.2))) arms r) r
    | .ite c a b =>
      let (c, bs) ← inner c
      return wrap bs (.ite c (← tail result a) (← tail result b)) result
    | e =>
      let (e, bs) ← inner e
      return wrap bs e result
  many (es : List Ex) : StateM Nat (List Ex × List Binding) := do
    let rs ← es.mapM inner
    return (rs.map (·.1), rs.flatMap (·.2))
  named (fs : List (String × Ex)) : StateM Nat (List (String × Ex) × List Binding) := do
    let (es, bs) ← many (fs.map (·.2))
    return ((fs.map (·.1)).zip es, bs)
  inner (e : Ex) : StateM Nat (Ex × List Binding) := do
    if e.isStatement then
      let n := s!"it{(← getModify (· + 1)) + 1}"
      return (.var n, [(n, e.statementType, ← tail e.statementType e)])
    match e with
    | .some a => let (a, bs) ← inner a; return (.some a, bs)
    | .field a n => let (a, bs) ← inner a; return (.field a n, bs)
    | .list es => let (es, bs) ← many es; return (.list es, bs)
    | .call f es => let (es, bs) ← many es; return (.call f es, bs)
    | .op o es => let (es, bs) ← many es; return (.op o es, bs)
    | .cons a b => let (a, x) ← inner a; let (b, y) ← inner b; return (.cons a b, x ++ y)
    | .pair a b => let (a, x) ← inner a; let (b, y) ← inner b; return (.pair a b, x ++ y)
    | .record t fs => let (fs, bs) ← named fs; return (.record t fs, bs)
    | .ctor t c fs => let (fs, bs) ← named fs; return (.ctor t c fs, bs)
    | .update t b fs => let (b, x) ← inner b; let (fs, y) ← named fs; return (.update t b fs, x ++ y)
    | .apply f es => let (f, x) ← inner f; let (es, y) ← many es; return (.apply f es, x ++ y)
    | .lam ps b r => return (.lam ps (← tail r b) r, [])
    | .ite c a b =>
      let (c, x) ← inner c; let (a, y) ← inner a; let (b, z) ← inner b
      return (.ite c a b, x ++ y ++ z)
    | e => return (e, [])

end Render
