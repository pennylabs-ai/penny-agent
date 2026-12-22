import Render.Ir

/-!
# From Lean definitions to the IR

`extract root names` reads the elaborated definitions of `names`, follows every reference inside the
namespace `root`, and returns a `Program`. Anything outside the supported subset is an error that
names the definition and the construct, never a silent approximation.

This file and the printer for each language are trusted: the theorems are about the Lean
definitions, and the link to the output is checked by replaying traces, not by proof.
-/

namespace Render
open Lean Meta

structure Context where
  root : Name
  /-- The definition being translated, for error messages. -/
  current : Name := .anonymous
  vars : FVarIdMap String := {}

structure State where
  used : Std.HashSet String := {}
  queue : Array Name := #[]
  seen : NameSet := {}

abbrev ExtractM := ReaderT Context <| StateRefT State MetaM

def unsupported (what : MessageData) : ExtractM α := do
  throwError "cannot render {(← read).current}: {what}"

/-- Schedules a definition of the core for translation. -/
def need (n : Name) : ExtractM Unit := do
  unless (← get).seen.contains n do
    modify fun s => { s with seen := s.seen.insert n, queue := s.queue.push n }

/-- A readable name that is unique inside the current function and does not hide a definition. -/
def fresh (n : Name) : ExtractM String := do
  let raw := n.eraseMacroScopes.toString (escape := false)
  let clean := String.ofList (raw.toList.filter fun c => c.isAlphanum || c == '_')
  let clean := if clean.startsWith "__" then (clean.drop 2).toString else clean
  let base := if clean.isEmpty || clean == "_" then "it" else clean
  let env ← getEnv
  let taken (s : String) : ExtractM Bool := do
    return (← get).used.contains s || env.contains ((← read).root ++ Name.mkSimple s)
  let mut name := base
  let mut i := 2
  while ← taken name do
    name := s!"{base}{i}"
    i := i + 1
  modify fun s => { s with used := s.used.insert name }
  return name

def withVar (x : Expr) (name : String) (k : ExtractM α) : ExtractM α :=
  withReader (fun c => { c with vars := c.vars.insert x.fvarId! name }) k

def withVars (xs : Array Expr) (names : Array String) (k : ExtractM α) : ExtractM α :=
  withReader (fun c => { c with
    vars := (xs.zip names).foldl (fun m (x, n) => m.insert x.fvarId! n) c.vars }) k

partial def toTy (e : Expr) : ExtractM Ty := do
  let e ← instantiateMVars e
  let e := e.consumeMData.headBeta
  if e.isForall then
    return ← forallTelescope e fun xs r => do
      return .fn (← xs.toList.mapM fun x => do toTy (← inferType x)) (← toTy r)
  match e.getAppFnArgs with
  | (``Nat, #[]) => return .nat
  | (``Int, #[]) => return .int
  | (``String, #[]) => return .str
  | (``Bool, #[]) => return .bool
  | (``Unit, #[]) => return .unit
  | (``PUnit, _) => return .unit
  | (``List, #[a]) => return .list (← toTy a)
  | (``Option, #[a]) =>
    let a ← toTy a
    if a matches .opt _ then unsupported m!"a nested Option, which `null` cannot represent"
    return .opt a
  | (``Prod, #[a, b]) => return .pair (← toTy a) (← toTy b)
  | (n, #[]) =>
    unless (← read).root.isPrefixOf n do unsupported m!"the type {e}"
    need n
    return .named n
  | _ => unsupported m!"the type {e}"

/-- The operator for `==` and `=` at a type. -/
def eqOp (t : Expr) : ExtractM Op := return .eq (← toTy t)

/-- The base of a `{ base with … }` update, if most fields are copied from one value. -/
def updateBase? (fields : List (Name × Expr)) (struct : Name) : Option Expr :=
  fields.findSome? fun (f, v) =>
    if v.isAppOfArity (struct ++ f) 1 then some v.appArg! else none

/-- The type that an abbreviation like `Time` stands for. -/
def behind (env : Environment) (t : Expr) : Expr :=
  match t with
  | .const n _ => match env.find? n with
    | some (.defnInfo d) => d.value
    | _ => t
  | _ => t

mutual

partial def toPat (e : Expr) : ExtractM Pat := do
  let e := e.consumeMData
  if let .fvar id := e then
    let some n := (← read).vars.get? id | unsupported m!"the pattern variable {e}"
    return .var n
  if let some n := e.rawNatLit? then return .lit (.nat n)
  if let .lit (.strVal s) := e then return .lit (.str s)
  match e.getAppFnArgs with
  | (``OfNat.ofNat, #[_, n, _]) => toPat n
  | (``Nat.succ, #[n]) => return .succ (← toPat n)
  | (``Nat.zero, _) => return .lit (.nat 0)
  | (``HAdd.hAdd, #[_, _, _, _, n, k]) =>
    match ← toPat k with
    | .lit (.nat 1) => return .succ (← toPat n)
    | _ => unsupported m!"the pattern {e}"
  | (``Bool.true, _) => return .lit (.bool true)
  | (``Bool.false, _) => return .lit (.bool false)
  | (``Option.none, _) => return .none
  | (``Option.some, #[_, a]) => return .some (← toPat a)
  | (``List.nil, _) => return .nil
  | (``List.cons, #[_, a, l]) => return .cons (← toPat a) (← toPat l)
  | (``Prod.mk, #[_, _, a, b]) => return .pair (← toPat a) (← toPat b)
  | (n, args) =>
    let some (.ctorInfo c) := (← getEnv).find? n | unsupported m!"the pattern {e}"
    unless (← read).root.isPrefixOf n do unsupported m!"the pattern {e}"
    need c.induct
    let names ← fieldNames c
    let fields ← (names.zip (args.toList.drop c.numParams)).mapM fun (f, a) => do
      return (f.toString, ← toPat a)
    if isStructure (← getEnv) c.induct then return .record c.induct fields
    return .ctor c.induct n.getString! fields

/-- The field names of a constructor. -/
partial def fieldNames (c : ConstructorVal) : ExtractM (List Name) :=
  forallTelescope c.type fun xs _ => do
    (xs.toList.drop c.numParams).mapM fun x => do
      let n ← x.fvarId!.getUserName
      if n.hasMacroScopes then unsupported m!"{c.name} has a field without a name"
      return n

/-- A proposition used as a condition. -/
partial def toCond (p : Expr) : ExtractM Ex := do
  let p := p.consumeMData.headBeta
  match p.getAppFnArgs with
  | (``Eq, #[t, a, b]) =>
    if t.isConstOf ``Bool then
      if b.isConstOf ``Bool.true then return ← toEx a
      if b.isConstOf ``Bool.false then return .op .not [← toEx a]
    return .op (← eqOp t) [← toEx a, ← toEx b]
  | (``Ne, #[t, a, b]) => return .op (.ne (← toTy t)) [← toEx a, ← toEx b]
  | (``Not, #[a]) => return .op .not [← toCond a]
  | (``And, #[a, b]) => return .op .and [← toCond a, ← toCond b]
  | (``Or, #[a, b]) => return .op .or [← toCond a, ← toCond b]
  | (``LT.lt, #[t, _, a, b]) => ordered t; return .op .lt [← toEx a, ← toEx b]
  | (``LE.le, #[t, _, a, b]) => ordered t; return .op .le [← toEx a, ← toEx b]
  | (``GT.gt, #[t, _, a, b]) => ordered t; return .op .lt [← toEx b, ← toEx a]
  | (``GE.ge, #[t, _, a, b]) => ordered t; return .op .le [← toEx b, ← toEx a]
  | (``Membership.mem, #[t, _, _, l, a]) =>
    unless (← toTy t) matches .nat | .int | .str | .bool do unsupported m!"membership at {t}"
    return .op .listContains [← toEx l, ← toEx a]
  | (``True, _) => return .lit (.bool true)
  | (``False, _) => return .lit (.bool false)
  | _ => unsupported m!"the condition {p}"
where
  ordered (t : Expr) : ExtractM Unit := do
    let t := behind (← getEnv) t
    unless t.isConstOf ``Nat || t.isConstOf ``Int do unsupported m!"an ordering on {t}"

partial def toLambda (e : Expr) (arity : Nat) : ExtractM Ex := do
  let e := e.consumeMData
  -- A bare reference to a core function needs no wrapper.
  if let .const n _ := e then
    if (← read).root.isPrefixOf n && !(← getEnv).isConstructor n
        && !(← getEnv).isProjectionFn n then
      need n
      return .ref n
  if let .fvar _ := e then return ← toEx e
  let e ← if e.isLambda then pure e else etaExpand e
  lambdaBoundedTelescope e arity fun xs b => do
    if xs.size != arity then unsupported m!"the function {e}"
    let names ← xs.mapM fun x => do fresh (← x.fvarId!.getUserName)
    let tys ← xs.mapM fun x => do toTy (← inferType x)
    withVars xs names do
      let r ← toTy (← inferType b)
      return .lam (names.zip tys).toList ((← toEx b).hoist r) r

partial def toMatch (m : MatcherApp) (e : Expr) : ExtractM Ex := do
  unless m.remaining.isEmpty do unsupported m!"a dependent match"
  let result ← toTy (← inferType e)
  let scrutinees ← m.discrs.toList.mapM fun d => return (← toEx d, ← toTy (← inferType d))
  -- Computed scrutinees get a name, so that no target language evaluates them more than once.
  let mut bindings := #[]
  let mut named := []
  for (s, t) in scrutinees, d in m.discrs.toList do
    if isPath s then named := named ++ [(s, t)] else
      let hint := if d.getAppFn.constName? matches some ``List.find? then `found else `value
      let n ← fresh hint
      bindings := bindings.push (n, t, s)
      named := named ++ [(.var n, t)]
  -- The matcher's own type is `(motive) → (discrs) → (∀ vars, motive p₁ … pₙ) → …`, which still
  -- shows the patterns as they were written.
  let info ← getConstInfo m.matcherName
  let type ← instantiateForall (info.instantiateTypeLevelParams m.matcherLevels.toList) m.params
  let first := 1 + m.discrs.size
  let arms ← forallBoundedTelescope type (some (first + m.alts.size)) fun all _ => do
    let altTypes ← (all.extract first all.size).mapM (inferType ·)
    (altTypes.zip m.alts).toList.mapM fun (altType, alt) => forallTelescope altType fun xs concl => do
      unless concl.getAppFn == all[0]! do unsupported m!"a dependent match"
      let written := binderNames alt
      let mut vars := #[]
      let mut names := #[]
      for x in xs, i in [0:xs.size] do
        let t ← inferType x
        unless t.isConstOf ``Unit || (← isProp t) do
          vars := vars.push x
          names := names.push (← fresh (written[i]?.getD (← x.fvarId!.getUserName)))
      withVars vars names do
        let body ← toEx (alt.beta xs)
        return ((← concl.getAppArgs.toList.mapM toPat).map (prune body), body)
  -- `match f x with | some y => …` reads best as `const y = f(x); if (y !== null) …`.
  let mut cols := named
  let mut arms := arms
  for (n, _, _) in bindings do
    let some i := cols.findIdx? (·.1 == .var n) | continue
    let vars := arms.filterMap fun (ps, _) => match ps[i]? with
      | some (.some (.var v)) => some v
      | some (.var v) => some v
      | _ => none
    if let [v] := vars then
      cols := cols.map fun (s, t) => (if s == .var n then .var v else s, t)
      arms := arms.map fun (ps, b) => (ps.zipIdx.map fun (p, j) =>
        if j != i then p else match p with
          | .some (.var _) => .some .any
          | .var _ => .any
          | p => p, b)
      bindings := bindings.map fun (m, t, s) => (if m == n then v else m, t, s)
  return bindings.foldr (fun (n, t, s) b => .bind n t s b result) (.cases cols arms result)
where
  isPath : Ex → Bool
    | .var _ => true
    | .field e _ => isPath e
    | _ => false
  binderNames : Expr → List Name
    | .lam n _ b _ => n :: binderNames b
    | .mdata _ e => binderNames e
    | _ => []
  /-- Unused pattern variables become wildcards. -/
  prune (body : Ex) : Pat → Pat
    | .var n => if body.count n == 0 then .any else .var n
    | .succ p => .succ (prune body p)
    | .some p => .some (prune body p)
    | .cons a b => .cons (prune body a) (prune body b)
    | .pair a b => .pair (prune body a) (prune body b)
    | .ctor t c fs => .ctor t c (fs.map fun (n, p) => (n, prune body p))
    | .record t fs => .record t (fs.map fun (n, p) => (n, prune body p))
    | p => p

partial def toEx (e : Expr) : ExtractM Ex := do
  let e := (← instantiateMVars e).consumeMData.headBeta
  match e with
  | .lit (.natVal n) => return .lit (.nat n)
  | .lit (.strVal s) => return .lit (.str s)
  | .fvar id =>
    let some n := (← read).vars.get? id | unsupported m!"the variable {e}"
    return .var n
  | .lam .. => toLambda e (← lambdaArity e)
  | .letE n t v b _ =>
    if ← isProp t then return ← toEx (b.instantiate1 v)
    let v' ← toEx v
    let t' ← toTy t
    let name ← fresh n
    withLetDecl n t v fun x => withVar x name do
      let b := b.instantiate1 x
      let result ← toTy (← inferType b)
      return .bind name t' v' (← toEx b) result
  | .proj s i b =>
    let some f := (getStructureFields (← getEnv) s)[i]? | unsupported m!"the projection {e}"
    if s == ``Prod then return .op (if i == 0 then .fst else .snd) [← toEx b]
    return .field (← toEx b) f.toString
  | _ =>
    if let some m ← matchMatcherApp? e then return ← toMatch m e
    -- `null` cannot stand for both `none` and `some none`, so refuse such a value wherever it is.
    let t ← whnfR (← inferType e)
    if t.isAppOf ``Option then discard <| toTy t
    toApp e
where
  lambdaArity (e : Expr) : ExtractM Nat := lambdaTelescope e fun xs _ => return xs.size

partial def toApp (e : Expr) : ExtractM Ex := do
  let env ← getEnv
  let nat (t : Expr) : Bool := (behind env t).isConstOf ``Nat
  let int (t : Expr) : Bool := (behind env t).isConstOf ``Int
  let op1 (o : Op) (a : Expr) : ExtractM Ex := return .op o [← toEx a]
  let op2 (o : Op) (a b : Expr) : ExtractM Ex := return .op o [← toEx a, ← toEx b]
  let withFn (o : Op) (n : Nat) (f l : Expr) : ExtractM Ex :=
    return .op o [← toEx l, ← toLambda f n]
  match e.getAppFnArgs with
  | (``OfNat.ofNat, #[_, n, _]) => toEx n
  | (``Nat.zero, _) => return .lit (.nat 0)
  | (``Nat.cast, #[t, _, a]) | (``IntCast.intCast, #[t, _, a]) =>
    if int t then op1 .natToInt a else unsupported m!"{e}"
  | (``Int.ofNat, #[a]) => op1 .natToInt a
  | (``Unit.unit, _) | (``PUnit.unit, _) => return .unit
  | (``Bool.true, _) => return .lit (.bool true)
  | (``Bool.false, _) => return .lit (.bool false)
  | (``id, #[_, a]) => toEx a
  -- control
  | (``ite, #[_, c, _, a, b]) => return .ite (← toCond c) (← toEx a) (← toEx b)
  | (``cond, #[_, c, a, b]) => return .ite (← toEx c) (← toEx a) (← toEx b)
  | (``dite, #[_, c, _, a, b]) =>
    let yes ← withLocalDeclD `h c fun h => toEx (a.beta #[h])
    let no ← withLocalDeclD `h (mkNot c) fun h => toEx (b.beta #[h])
    return .ite (← toCond c) yes no
  | (``Decidable.decide, #[p, _]) => toCond p
  -- booleans and equality
  | (``and, #[a, b]) => op2 .and a b
  | (``or, #[a, b]) => op2 .or a b
  | (``not, #[a]) => op1 .not a
  | (``BEq.beq, #[t, _, a, b]) => op2 (← eqOp t) a b
  | (``bne, #[t, _, a, b]) => op2 (.ne (← toTy t)) a b
  -- numbers
  | (``HAdd.hAdd, #[t, _, _, _, a, b]) => if nat t || int t then op2 .add a b else unsupported m!"{e}"
  | (``HMul.hMul, #[t, _, _, _, a, b]) => if nat t || int t then op2 .mul a b else unsupported m!"{e}"
  | (``HSub.hSub, #[t, _, _, _, a, b]) =>
    if nat t then op2 .sub a b else if int t then op2 .intSub a b else unsupported m!"{e}"
  | (``HDiv.hDiv, #[t, _, _, _, a, b]) => if nat t then op2 .div a b else unsupported m!"{e}"
  | (``HMod.hMod, #[t, _, _, _, a, b]) => if nat t then op2 .mod a b else unsupported m!"{e}"
  | (``Neg.neg, #[t, _, a]) => if int t then op1 .intNeg a else unsupported m!"{e}"
  | (``Min.min, #[t, _, a, b]) => if nat t || int t then op2 .min a b else unsupported m!"{e}"
  | (``Max.max, #[t, _, a, b]) => if nat t || int t then op2 .max a b else unsupported m!"{e}"
  -- strings
  | (``HAppend.hAppend, #[t, _, _, _, a, b]) | (``Append.append, #[t, _, a, b]) => append t a b
  | (``ToString.toString, #[t, _, a]) => text t a
  | (``String.isEmpty, #[a]) => op1 .strIsEmpty a
  | (``String.intercalate, #[s, l]) => op2 .strJoin l s
  | (``String.splitOn, #[a, b]) => op2 .strSplit a b
  | (``String.toLower, #[a]) => op1 .strLower a
  -- lists
  | (``List.nil, _) => return .list []
  | (``List.cons, #[_, a, l]) =>
    match ← toEx a, ← toEx l with
    | a, .list es => return .list (a :: es)
    | a, l => return .cons a l
  | (``List.map, #[_, _, f, l]) => withFn .listMap 1 f l
  | (``List.filter, #[_, f, l]) => withFn .listFilter 1 f l
  | (``List.filterMap, #[_, _, f, l]) => withFn .listFilterMap 1 f l
  | (``List.flatMap, #[_, _, f, l]) => withFn .listFlatMap 1 f l
  | (``List.any, #[_, l, f]) => withFn .listAny 1 f l
  | (``List.all, #[_, l, f]) => withFn .listAll 1 f l
  | (``List.find?, #[_, f, l]) => withFn .listFind 1 f l
  | (``List.findSome?, #[_, _, f, l]) => withFn .listFindSome 1 f l
  | (``List.takeWhile, #[_, f, l]) => withFn .listTakeWhile 1 f l
  | (``List.foldl, #[_, _, f, z, l]) =>
    return .op .listFoldl [← toEx l, ← toLambda f 2, ← toEx z]
  | (``List.length, #[_, l]) => op1 .listLength l
  | (``List.isEmpty, #[_, l]) => op1 .listIsEmpty l
  | (``List.reverse, #[_, l]) => op1 .listReverse l
  | (``List.head?, #[_, l]) => op1 .listHead l
  | (``List.getLast?, #[_, l]) => op1 .listLast l
  | (``List.take, #[_, n, l]) => op2 .listTake l n
  | (``List.drop, #[_, n, l]) => op2 .listDrop l n
  | (``List.contains, #[t, _, l, a]) | (``List.elem, #[t, _, a, l]) =>
    let ty ← toTy t
    unless ty matches .nat | .int | .str | .bool do unsupported m!"List.contains at {t}"
    op2 .listContains l a
  -- options
  | (``Option.none, _) => return .none
  | (``Option.some, #[_, a]) => return .some (← toEx a)
  | (``Option.isSome, #[_, a]) => op1 .optIsSome a
  | (``Option.isNone, #[_, a]) => op1 .optIsNone a
  | (``Option.getD, #[_, a, d]) => op2 .optGetD a d
  | (``Option.map, #[_, _, f, a]) => withFn .optMap 1 f a
  | (``Option.bind, #[_, _, a, f]) => withFn .optBind 1 f a
  | (``Option.toList, #[_, a]) => op1 .optToList a
  | (``Option.or, #[_, a, b]) => op2 .optOr a b
  -- pairs
  | (``Prod.mk, #[_, _, a, b]) => return .pair (← toEx a) (← toEx b)
  | (``Prod.fst, #[_, _, a]) => op1 .fst a
  | (``Prod.snd, #[_, _, a]) => op1 .snd a
  | (n, args) => core n args
where
  append (t a b : Expr) : ExtractM Ex := do
    match ← toTy (behind (← getEnv) t) with
    | .str => return .op .strAppend [← toEx a, ← toEx b]
    | .list _ => return .op .listAppend [← toEx a, ← toEx b]
    | _ => unsupported m!"{e}"
  text (t a : Expr) : ExtractM Ex := do
    match ← toTy t with
    | .str => toEx a
    | .nat => return .op .strOfNat [← toEx a]
    | .int => return .op .strOfInt [← toEx a]
    | _ => unsupported m!"toString at {t}"
  /-- Definitions, constructors and projections of the core itself. -/
  core (n : Name) (args : Array Expr) : ExtractM Ex := do
    let env ← getEnv
    if n.isAnonymous then
      -- A local function applied to arguments.
      let .fvar _ := e.getAppFn | unsupported m!"{e}"
      return .apply (← toEx e.getAppFn) (← e.getAppArgs.toList.mapM toEx)
    -- `String.contains` with a string pattern and `String.trimAscii` go through the core's own
    -- wrappers, whose implementation each language supplies.
    if n == (← read).root ++ `Text ++ `has then return .op .strContains (← args.toList.mapM toEx)
    if n == (← read).root ++ `Text ++ `trim then return .op .strTrim (← args.toList.mapM toEx)
    unless (← read).root.isPrefixOf n do unsupported m!"{n} is not in the renderable subset, in {e}"
    if let some (.ctorInfo c) := env.find? n then
      if args.size < c.numParams + c.numFields then return ← toLambda e (c.numParams + c.numFields - args.size)
      need c.induct
      let names ← fieldNames c
      let values := names.zip (args.toList.drop c.numParams)
      if isStructure env c.induct then
        if let some base := updateBase? values c.induct then
          let changed := values.filter fun (f, v) =>
            !(v.isAppOfArity (c.induct ++ f) 1 && v.appArg! == base)
          if changed.isEmpty then return ← toEx base
          return .update c.induct (← toEx base) (← changed.mapM fun (f, v) => return (f.toString, ← toEx v))
        return .record c.induct (← values.mapM fun (f, v) => return (f.toString, ← toEx v))
      return .ctor c.induct n.getString! (← values.mapM fun (f, v) => return (f.toString, ← toEx v))
    if let some p ← getProjectionFnInfo? n then
      if args.size == 0 then return ← toLambda e 1
      let of ← toEx args[p.numParams]!
      let rest := args.toList.drop (p.numParams + 1)
      let f := Ex.field of n.getString!
      if rest.isEmpty then return f
      return .apply f (← rest.mapM toEx)
    need n
    let arity ← forallTelescope (← getConstInfo n).type fun xs _ => return xs.size
    if arity == 0 then return .ref n
    if args.size == 0 then return .ref n
    if args.size < arity then return ← toLambda e (arity - args.size)
    let args ← args.toList.mapM toEx
    if args.length == arity then return .call n args
    return .apply (.call n (args.take arity)) (args.drop arity)

end

def docOf (n : Name) : MetaM (Option String) := do
  return (← findDocString? (← getEnv) n).map fun s => s.trimAscii.toString

/-- The default value of a structure field, when it does not depend on other fields. -/
def defaultOf (struct field : Name) : ExtractM (Option Ex) := do
  let some fn := getDefaultFnForField? (← getEnv) struct field | return none
  let some value := (← getConstInfo fn).value? | return none
  lambdaTelescope value fun xs body => do
    if xs.any fun x => body.containsFVar x.fvarId! then
      unsupported m!"the default of {struct}.{field} depends on another field"
    let body := if body.isAppOfArity ``id 2 then body.appArg! else body
    return some (← toEx body)

def toDecl (n : Name) : ExtractM Decl := withReader ({ · with current := n }) do
  modify ({ · with used := {} })
  let env ← getEnv
  let doc ← docOf n
  let info ← getConstInfo n
  match info with
  | .inductInfo i =>
    unless i.numParams == 0 && i.numIndices == 0 do unsupported m!"it is generic"
    if isStructure env n then
      let ctor := getStructureCtor env n
      let fields ← forallTelescope ctor.type fun xs _ => xs.toList.mapM fun x => do
        let f ← x.fvarId!.getUserName
        return { name := f.toString, type := ← toTy (← inferType x), doc := ← docOf (n ++ f),
                 default := ← defaultOf n f : Field }
      return .record n doc fields
    let ctors ← i.ctors.mapM fun c => do
      let .ctorInfo ci ← getConstInfo c | unsupported m!"{c}"
      let names ← fieldNames ci
      let fields ← forallTelescope ci.type fun xs _ => (xs.toList.zip names).mapM fun (x, f) => do
        return { name := f.toString, type := ← toTy (← inferType x) : Field }
      return { name := c.getString!, doc := ← docOf c, fields : Ctor }
    if ctors.all (·.fields.isEmpty) then return .enum n doc ctors
    return .union n doc ctors
  | .defnInfo d =>
    if d.type.isSort then
      return .alias n doc (← toTy d.value)
    let some eqn ← getUnfoldEqnFor? n (nonRec := true) | unsupported m!"it has no unfolding equation"
    forallTelescope (← getConstInfo eqn).type fun _ body => do
      let some (_, lhs, rhs) := body.eq? | unsupported m!"an unexpected unfolding equation"
      let xs := lhs.getAppArgs
      let names ← xs.mapM fun x => do fresh (← x.fvarId!.getUserName)
      let tys ← xs.mapM fun x => do toTy (← inferType x)
      withVars xs names do
        let result ← toTy (← inferType rhs)
        let value := (← toEx rhs).hoist result
        if xs.isEmpty then return .const n doc result value
        return .func n doc (names.zip tys).toList result value
  | _ => unsupported m!"it is neither a type nor a definition"

/-- Position in the sources, so that the output reads in the order the core was written. -/
def position (n : Name) : MetaM (Nat × Nat) := do
  let env ← getEnv
  let line := (← findDeclarationRanges? n).map (·.range.pos.line) |>.getD 0
  return ((env.getModuleIdxFor? n).map (·.toNat) |>.getD 0, line)

def isType : Decl → Bool
  | .func .. | .const .. => false
  | _ => true

/-- Translates `roots` and everything they use inside the namespace `root`. -/
partial def extract (root : Name) (roots : List Name) : MetaM Program := do
  let run : ExtractM (Array Decl) := do
    roots.forM need
    let mut out := #[]
    let mut i := 0
    while i < (← get).queue.size do
      out := out.push (← toDecl (← get).queue[i]!)
      i := i + 1
    return out
  let decls ← (run.run { root }).run' {}
  let keyed ← decls.mapM fun d => return (← position d.name, d)
  let sorted := keyed.qsort (fun a b => a.1.1 < b.1.1 || (a.1.1 == b.1.1 && a.1.2 < b.1.2))
  let decls := sorted.toList.map (·.2)
  return { types := decls.filter isType, functions := decls.filter (!isType ·) }

end Render
