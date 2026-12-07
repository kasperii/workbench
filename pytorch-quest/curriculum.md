---
id: pytorch-quest
title: PyTorch Quest
tagline: From your first tensor to training like a pro, one small win at a time.
version: 1
---

<!--
=====================================================================
 CURRICULUM FORMAT  (the platform reads this file at start-up)
=====================================================================
Swap this file for another one written in the same format and the
platform builds a new course from it. Progress is stored per `id`
from the front matter above, so different courses never clash.

  # Glossary                 Special section: one term per list item
  - **term** (alias, alias): definition
  - **`code.term`**: terms in backticks also become tappable inside
                     code blocks and inline code

  # Module title {id=tensors glyph=∇}
  Intro text for the module (markdown).

  ## Task title {type=mcq xp=10 id=optional-id}
  Prompt (markdown, code blocks allowed).
  Link glossary terms in prose with [[term]] or [[term|shown text]].

  ### Explain       Deeper explanation behind the "Explain" button
  ### Why           Shown after the task is solved

Task types and the sections they read
  read     Lesson card. Just the prompt.
  mcq      ### Options    - [x] correct   - [ ] wrong
                          (several [x] = "select all that apply")
  fill     ### Code       fenced code with blanks {{answer|alt answer}}
           ### Distractors  list of extra word-bank chips
           attribute input=type  -> type into the blanks instead of a word bank
  order    ### Code       fenced code, lines in the correct order
           ### Accept     optional: more fenced blocks = other valid orders
           ### Distractors  optional fenced block of lines that don't belong
  predict  ### Answer     list of accepted answers
           attribute match=exact|shape|number (shape compares the numbers,
           so "torch.Size([2, 3])", "(2, 3)" and "2,3" are all equal)
  bug      ### Code       fenced code; end the faulty line(s) with  #!
                          (tapping any marked line counts as correct)
  match    ### Pairs      - left side :: right side

Default XP: read 5, mcq 10, predict 15, fill 15, bug 15, match 15, order 20.
=====================================================================
-->

# Glossary

- **tensor** (tensors): PyTorch's core data type: an n-dimensional grid of numbers with a shape, a dtype and a device. Think NumPy array that can live on a GPU and track gradients.
- **scalar** (scalars): A 0-dimensional tensor: a single number, with shape `torch.Size([])`.
- **shape** (shapes, `.shape`, `.size`): The size of a tensor along each dimension, outermost first. `torch.zeros(2, 3)` has shape `(2, 3)`.
- **`torch.Size`**: The type of `x.shape`. It's a tuple subclass, so you can index it (`x.shape[0]`) and compare it with plain tuples.
- **dimension** (dimensions, dim, dims, axis, ndim, `dim`, `.ndim`): One axis of a tensor. Many functions take `dim=` to choose the axis to work along; negative values count from the end, so `dim=-1` is the last one.
- **dtype** (dtypes, `.dtype`, `torch.float32`, `torch.int64`, `torch.long`): The element type of a tensor. Floats default to `torch.float32`, integers to `torch.int64` (also called `torch.long`).
- **`.numel`**: Number of elements: the product of the shape. `torch.ones(2, 3).numel()` is 6.
- **broadcasting** (broadcast, broadcasts): Rules that let an operation combine tensors of different shapes by virtually stretching size-1 or missing dimensions, without copying data.
- **`.reshape`**: Returns the same data in a new shape. Pass `-1` for one dimension and PyTorch infers it.
- **`.view`**: Like `reshape`, but never copies: it only works when the memory layout allows it, and the result shares storage with the original.
- **`.squeeze`**: Removes dimensions of size 1. `squeeze(0)` removes only dimension 0, and only if it has size 1.
- **`.unsqueeze`**: Inserts a new dimension of size 1 at a position, for example to add a batch dimension.
- **`.permute`**: Reorders all dimensions. `x.permute(2, 0, 1)` turns an `(H, W, C)` image into `(C, H, W)`.
- **`.T`**: Transpose of a 2-D tensor: rows become columns.
- **matrix multiplication** (matmul, `torch.matmul`): Dot products of rows with columns: `(n, k) @ (k, m) → (n, m)`. Written `a @ b` or `torch.matmul(a, b)`.
- **elementwise** (element-wise): An operation applied to each pair of matching elements independently, like `a * b` or `a + b`.
- **`keepdim`**: Argument to reductions like `sum` and `mean`. It keeps the reduced dimension with size 1 instead of dropping it, so the result still broadcasts against the input.
- **`.item`**: Turns a one-element tensor into a plain Python number.
- **`torch.from_numpy`**: Wraps a NumPy array as a tensor without copying; both share the same memory.
- **autograd**: PyTorch's automatic differentiation engine. It records operations on tensors with `requires_grad=True` and computes gradients when you call `.backward()`.
- **computational graph** (graph): The record autograd builds of how each tensor was computed. Backward walks it in reverse, applying the chain rule.
- **gradient** (gradients): The derivative of the loss with respect to a parameter: which direction, and how strongly, to nudge it to reduce the loss.
- **`requires_grad`**: Flag telling autograd to track operations on this tensor so gradients can be computed for it.
- **`.backward`**: Called on a scalar (usually the loss), it computes gradients for every tensor in its graph that requires grad and adds them into their `.grad`.
- **`.grad`**: Where gradients land after `.backward()`. They accumulate (add up) until you reset them.
- **leaf tensor** (leaf, leaves): A tensor you created directly rather than as the result of an operation, such as model weights. Leaves with `requires_grad=True` get their `.grad` filled in.
- **`torch.no_grad`**: `with torch.no_grad():` turns off graph-building inside the block. Faster and lighter; use it for evaluation and manual weight updates.
- **`.detach`**: Returns a tensor sharing the same data but cut off from the graph, so no gradient flows through it.
- **`nn.Module`**: Base class for every model and layer. Subclass it, create layers in `__init__`, and describe the computation in `forward`.
- **`forward`**: The method that defines what a module computes. Call the module itself, `model(x)`, rather than `model.forward(x)`, so PyTorch's hooks run.
- **parameters** (parameter, weights, weight, bias, `.parameters`): The learnable tensors inside a module (weights and biases). `model.parameters()` yields them all, for example to hand to an optimizer.
- **`nn.Linear`** (linear layer, fully connected): A fully connected layer computing `x @ W.T + b`. `nn.Linear(in_features, out_features)` acts on the last dimension.
- **activation function** (activation, activations, nonlinearity): A nonlinear function between layers (ReLU, GELU, tanh). Without one, stacked linear layers collapse into a single linear map.
- **ReLU** (`nn.ReLU`, `torch.relu`, relu): Rectified linear unit, `max(0, x)`: zeroes negatives and keeps positives. A common default activation.
- **`nn.Sequential`** (Sequential): A container that runs its modules one after another. Handy when `forward` would just call each layer in order.
- **`nn.ModuleList`** (ModuleList): A list that registers the modules inside it, so their parameters appear in `model.parameters()`. A plain Python list doesn't.
- **logits** (logit): Raw, unnormalized scores from the last layer, before softmax. Classification losses like `CrossEntropyLoss` expect logits.
- **softmax** (`torch.softmax`): Turns a vector of scores into probabilities that are positive and sum to 1: `exp(xᵢ) / Σ exp(xⱼ)`.
- **loss function** (loss, losses, criterion): Scores how wrong the predictions are. Training means making it smaller.
- **`nn.CrossEntropyLoss`** (CrossEntropyLoss, cross-entropy): The standard classification loss. It takes logits of shape `(N, C)` and target class indices of shape `(N,)` with dtype long.
- **`nn.MSELoss`** (MSELoss, MSE, mean squared error): The classic regression loss: the average of `(prediction − target)²`.
- **optimizer** (optimizers, `torch.optim`): Updates parameters from their gradients. You build it from `model.parameters()` and a learning rate.
- **learning rate** (lr, `lr`): How big each update step is. Too high and training diverges; too low and it crawls.
- **SGD** (`torch.optim.SGD`, gradient descent): Stochastic gradient descent: `w ← w − lr · grad`, optionally with momentum.
- **Adam** (`torch.optim.Adam`): An optimizer that adapts the step size per parameter using running averages of past gradients. A robust default.
- **`optimizer.zero_grad`** (zero_grad): Resets the `.grad` of every parameter so gradients from the previous step don't pile up.
- **`optimizer.step`**: Applies one update to every parameter using its current `.grad`.
- **epoch** (epochs): One full pass over the training dataset.
- **batch** (batches, mini-batch, batch size, `batch_size`): A group of samples processed together. The batch is almost always dimension 0.
- **`Dataset`**: Holds your samples. A map-style dataset implements `__len__` and `__getitem__(idx)`.
- **`DataLoader`**: Wraps a Dataset and yields batches: it shuffles, groups samples, stacks them into tensors, and can load in parallel worker processes.
- **training mode** (train mode, eval mode, `model.train`, `model.eval`): `model.train()` and `model.eval()` switch layers like Dropout and BatchNorm between training and inference behaviour. They don't touch autograd.
- **dropout** (`nn.Dropout`): Regularization that randomly zeroes activations during training so the network can't lean on any single unit. Off in eval mode.
- **overfitting** (overfit, overfits): When a model memorizes its training data and does worse on new data. Deliberately overfitting one tiny batch is a great bug check.
- **device** (devices, `device`): Where a tensor lives and gets computed: `"cpu"`, `"cuda"` (NVIDIA GPU) or `"mps"` (Apple silicon). Tensors in one operation must share a device.
- **CUDA** (cuda, GPU, GPUs, `torch.cuda`): NVIDIA's GPU platform. In PyTorch, `"cuda"` devices are GPUs.
- **`.to`**: `.to(device)` or `.to(dtype)` returns the tensor, or moves the module, to another device or dtype.
- **`state_dict`**: A dictionary from parameter names to tensors. The recommended thing to save and load for models and optimizers.
- **transfer learning** (fine-tuning, fine-tune, freeze, freezing, frozen): Starting from a model trained on another task, optionally freezing its early layers, and training a new head on your data.
- **convolution** (`nn.Conv2d`, conv, Conv2d, convolutional): Slides small learned filters over an image. Each filter looks at a local patch across all input channels and produces one output channel.
- **channel** (channels): A feature dimension of image-like data: 3 for RGB input, often 16–512 inside a CNN. PyTorch orders images as `(N, C, H, W)`.
- **kernel** (kernel size, `kernel_size`, filter, filters): The small window of weights, such as 3×3, that a convolution slides over the input.
- **padding** (`padding`): An extra border, usually zeros, added around the input so the kernel can reach the edges. `padding=1` with a 3×3 kernel keeps height and width unchanged.
- **stride** (`stride`): How many pixels the kernel moves per step. Stride 2 roughly halves height and width.
- **pooling** (`nn.MaxPool2d`, max pooling, MaxPool2d): Downsamples by taking the max (or mean) over small windows. `MaxPool2d(2)` halves height and width.
- **`torch.flatten`** (flatten): `torch.flatten(x, 1)` merges every dimension from 1 onward, turning `(N, C, H, W)` into `(N, C·H·W)` for a Linear layer.
- **embedding** (embeddings, `nn.Embedding`): A learnable lookup table that maps integer ids, like tokens, to dense vectors.
- **attention** (self-attention, scaled dot-product attention): Each position's output is a weighted average of values, weighted by how well its query matches every key: `softmax(QKᵀ / √d) · V`.
- **query, key, value** (query, queries, key, keys, value, values, Q, K, V): The three projections attention uses: queries ask, keys get matched against queries, and values are what gets mixed together.
- **causal mask** (mask, masking, `masked_fill`): Hides future positions so each token can only attend to itself and earlier tokens, as in GPT-style models.
- **`.argmax`**: Index of the largest value along a dimension. On logits it gives the predicted class.
- **`.transpose`**: Swaps two dimensions. `k.transpose(-2, -1)` swaps the last two, which is how you get Kᵀ for a batch.
- **`nn.LayerNorm`** (LayerNorm, layer norm, layer normalization): Normalizes each sample's last dimension to mean 0 and variance 1, then applies a learnable scale and shift. Standard in transformers.
- **weight decay** (`weight_decay`, L2 regularization): Gently pulls every weight towards zero on each step, which discourages huge weights and helps against overfitting.
- **AdamW** (`torch.optim.AdamW`): Adam with weight decay applied directly to the weights instead of mixed into the gradient. The default optimizer for transformers.
- **learning rate scheduler** (scheduler, schedulers, LR schedule, `lr_scheduler`, `scheduler`): Changes the learning rate during training, for example warming it up and then decaying it. Call `scheduler.step()` at the rhythm the scheduler expects, usually once per epoch or once per batch.
- **warmup** (LR warmup, warm-up): Starting with a tiny learning rate and ramping up over the first few hundred steps, so early, noisy gradients can't throw the weights far off.
- **exploding gradients** (exploding gradient): Gradients that grow huge, often in deep or recurrent networks, so one step wrecks the weights and the loss turns into `nan`.
- **gradient clipping** (clip, clipping, `clip_grad_norm_`, `torch.nn.utils.clip_grad_norm_`): Rescales all gradients so their combined norm is at most `max_norm`. It goes between `backward()` and `step()`.
- **mixed precision** (AMP, automatic mixed precision, `torch.autocast`, autocast, bfloat16, float16, half precision): Running most math in 16-bit floats, which is faster and lighter on GPUs, while keeping sensitive operations such as reductions and the weights themselves in float32.
- **`GradScaler`** (`torch.amp.GradScaler`, loss scaling): Multiplies the loss before `backward()` so tiny float16 gradients don't round to zero, then unscales them before the optimizer step. Not needed with bfloat16.
- **residual connection** (residual, residuals, skip connection, skip connections): Adding a block's input to its output, `x + f(x)`. Gradients can flow straight through the addition, which is what makes very deep networks trainable.
- **`torch.compile`** (compile): Wraps a model so PyTorch traces it and generates fused, optimized kernels. Same results, often noticeably faster; the first call is slow while it compiles.
- **vanishing gradients** (vanishing gradient): Gradients that shrink layer by layer on the way back, so early layers barely learn. Residual connections and normalization fight it.

# Tensors 101 {id=tensors glyph="[ ]"}

Everything in PyTorch is a tensor: your data, your model's weights, its predictions, even the loss. This module gets you fluent in making them and reading their shapes.

## What is a tensor? {type=read}

A [[tensor]] is a grid of numbers with any number of [[dimension|dimensions]]. Each tensor has a [[shape]] (its size along each dimension) and a [[dtype]] (what kind of numbers it holds).

```python
import torch

s = torch.tensor(3.14)        # 0-d: scalar
v = torch.tensor([1, 2, 3])   # 1-d: vector
m = torch.tensor([[1, 2],
                  [3, 4]])    # 2-d: matrix

print(m.shape)   # torch.Size([2, 2])
print(m.ndim)    # 2
```

Coming from NumPy? It's the same idea. The two superpowers are that tensors can run on a [[GPU]] and can remember how they were computed, so PyTorch can work out [[gradient|gradients]] for you.

### Explain

`m.shape` returns a `torch.Size`, which behaves like a tuple: `m.shape[0]` is the number of rows. `m.size()` returns the same thing.

Real data quickly goes past 2-D:

| Data | Typical shape |
|---|---|
| batch of feature vectors | `(batch, features)` |
| batch of grayscale images | `(batch, height, width)` |
| batch of colour images | `(batch, channels, height, width)` |
| batch of token embeddings | `(batch, seq_len, dim)` |

Reading shapes fluently is most of the battle in PyTorch. Nearly every bug you'll hit early on is a shape that isn't what you thought it was.

## Shape check {type=mcq}

What does this print?

```python
x = torch.tensor([[1, 2, 3],
                  [4, 5, 6]])
print(x.shape)
```

### Options

- [x] `torch.Size([2, 3])`
- [ ] `torch.Size([3, 2])`
- [ ] `torch.Size([6])`
- [ ] `torch.Size([2, 3, 1])`

### Explain

A [[shape]] lists sizes from the **outermost** list inward. Count the brackets: the outer list holds 2 items (the rows), and each row holds 3 numbers.

A quick way to sanity-check any shape is `x.numel()`, the total number of elements, which must equal the product of the shape: 2 × 3 = 6 here.

### Why

The outer list has 2 rows, each with 3 elements, so the shape is `(2, 3)`.

## Factory functions {type=fill}

You rarely type tensors out by hand. Fill in the factory functions so each line makes what its comment says.

### Code

```python
zeros = torch.{{zeros}}(2, 3)       # all 0.
ones  = torch.{{ones}}(4)           # all 1.
noise = torch.{{rand}}(3, 3)        # U[0, 1)
steps = torch.{{arange}}(0, 10, 2)  # 0,2,4,6,8
```

### Distractors

- randn
- range
- empty
- linspace

### Explain

The common tensor makers:

- `torch.zeros(*shape)`, `torch.ones(*shape)`: constant fill.
- `torch.rand(*shape)`: uniform random numbers in [0, 1).
- `torch.randn(*shape)`: samples from a standard normal (mean 0, std 1). This is what you'd use for random weights.
- `torch.arange(start, end, step)`: like Python's `range`; the end is excluded.
- `torch.linspace(start, end, steps)`: `steps` evenly spaced points, end included.
- `torch.empty(*shape)`: allocates memory without initializing it. Fast, but full of garbage values.

There are also `_like` versions, such as `torch.zeros_like(x)`, which copy the shape, dtype and device of an existing tensor.

### Why

`zeros`, `ones`, `rand` (uniform in [0, 1)) and `arange` (end excluded, so it stops at 8).

## Default dtypes {type=mcq}

What are the [[dtype|dtypes]] of `a` and `b`?

```python
a = torch.tensor([1, 2, 3])
b = torch.tensor([1.0, 2, 3])
```

### Options

- [x] `a` is `torch.int64`, `b` is `torch.float32`
- [ ] `a` is `torch.int32`, `b` is `torch.float64`
- [ ] `a` is `torch.int64`, `b` is `torch.float64`
- [ ] both are `torch.float32`

### Explain

PyTorch infers the dtype from the Python values:

- Python `int`s become `torch.int64` (also called `torch.long`).
- If any value is a `float`, the whole tensor becomes the default float dtype, `torch.float32`.

That second rule differs from NumPy, which defaults to `float64`. Neural networks almost always run in float32 (or lower precision), because it's half the memory and much faster on GPUs.

You can always be explicit: `torch.tensor([1, 2, 3], dtype=torch.float32)`, or convert later with `.float()`, `.long()` or `.to(torch.float16)`.

### Why

Integers default to int64; a single float makes the tensor float32, PyTorch's default float type.

## Counting elements {type=predict match=number}

What does this return?

```python
torch.ones(2, 3, 4).numel()
```

### Answer

- 24

### Explain

`numel()` is the number of elements: the product of all the sizes in the [[shape]]. Here that's 2 × 3 × 4.

It's a handy check when reshaping: a [[.reshape|reshape]] only works if the new shape has the same number of elements as the old one.

### Why

2 × 3 × 4 = 24 elements.

## The NumPy bridge {type=match}

Match each goal with the PyTorch code that does it.

### Pairs

- Wrap a NumPy array, sharing memory :: `torch.from_numpy(a)`
- Get a NumPy array back :: `t.numpy()`
- Get a plain Python number :: `t.item()`
- Get nested Python lists :: `t.tolist()`
- New zeros with the same shape :: `torch.zeros_like(t)`

### Explain

`torch.from_numpy(a)` and `t.numpy()` don't copy: the tensor and the array share the same memory, so changing one changes the other. Use `torch.tensor(a)` when you want an independent copy.

`.item()` only works on tensors with exactly one element; it's how you pull out a loss value for logging. `.tolist()` works on any size.

`.numpy()` only works for CPU tensors that don't require grad. For a GPU tensor you'd write `t.detach().cpu().numpy()`.

## Crash on average {type=bug}

This code crashes with a `RuntimeError`. Tap the line that causes it.

### Code

```python
x = torch.tensor([1, 2, 3, 4])
total = x.sum()
avg = x.mean()  #!
print(total, avg)
```

### Explain

Look at the [[dtype]] of `x`. All values are Python ints, so it's `torch.int64`.

`sum()` is happy with integers, but `mean()` refuses: the average of integers usually isn't an integer, and PyTorch won't guess what output type you want. The error says something like *"mean(): could not infer output dtype. Input dtype must be either a floating point or complex dtype"*.

### Why

`mean()` needs a floating-point tensor. Fix it with `x.float().mean()`, or create `x` with `dtype=torch.float32`.

# Tensor operations {id=ops glyph=⊗}

Math, reshaping and indexing. These are the moves you'll use in every model, and where most shape bugs are born.

## Two kinds of multiply {type=read}

`*` multiplies [[elementwise]]. `@` does [[matrix multiplication]].

```python
a = torch.tensor([[1., 2.], [3., 4.]])
b = torch.tensor([[10., 20.], [30., 40.]])

a * b
# tensor([[ 10.,  40.],
#         [ 90., 160.]])

a @ b
# tensor([[ 70., 100.],
#         [150., 220.]])
```

The shape rule for `@`: the inner sizes must match, and they disappear. `(n, k) @ (k, m) → (n, m)`.

### Explain

`a @ b` is the same as `torch.matmul(a, b)`. With more than two dimensions, `@` treats the leading dimensions as a batch: `(B, n, k) @ (B, k, m) → (B, n, m)`. That's how a whole batch of attention scores gets computed in one line.

Every `nn.Linear` layer is a matrix multiply plus a bias, so this rule tells you whether layers fit together.

## Broadcast it {type=mcq}

What is the [[shape]] of `a + b`?

```python
a = torch.ones(3, 1)
b = torch.ones(1, 4)
c = a + b
```

### Options

- [x] `(3, 4)`
- [ ] `(3, 1)`
- [ ] `(1, 4)`
- [ ] It raises an error

### Explain

[[broadcasting|Broadcasting]] lines the shapes up from the **right** and compares them one dimension at a time. Two sizes are compatible when they're equal, or when one of them is 1. A size-1 dimension gets stretched to match the other.

```text
a:  3 x 1
b:  1 x 4
→   3 x 4
```

No data is copied; PyTorch just reuses the same values. This is how `x - x.mean(dim=0)` subtracts a per-column mean from every row.

### Why

Each size-1 dimension stretches to match the other tensor: 3 rows × 4 columns.

## Will it broadcast? {type=mcq}

Which pairs of shapes can be [[broadcasting|broadcast]] together? Select all that apply.

### Options

- [x] `(5, 3)` and `(3,)`
- [ ] `(5, 3)` and `(5,)`
- [x] `(2, 1, 4)` and `(3, 1)`
- [ ] `(4, 2)` and `(2, 4)`
- [x] `(8, 1, 6, 1)` and `(7, 1, 5)`

### Explain

Align the shapes on the right, pad the shorter one with 1s on the left, then check each column: equal, or one of them is 1.

```text
(5, 3)    vs (1, 3)      → (5, 3)       ok
(5, 3)    vs (1, 5)      → 3 vs 5       fails
(2, 1, 4) vs (1, 3, 1)   → (2, 3, 4)    ok
(4, 2)    vs (2, 4)      → 2 vs 4       fails
(8,1,6,1) vs (1,7,1,5)   → (8, 7, 6, 5) ok
```

The `(5, 3)` and `(5,)` case trips people up: a 1-D tensor lines up with the **last** dimension. To add a per-row value, make it `(5, 1)` with `.unsqueeze(1)`.

### Why

Compare from the right: sizes must be equal or 1. The second and fourth pairs clash in their last dimension.

## Reshape shuffle {type=fill}

Fill in the methods so every line produces the shape in its comment.

### Code

```python
x = torch.arange(12)             # (12,)
a = x.{{reshape|view}}(3, 4)       # (3, 4)
b = x.reshape(2, {{-1|2}}, 3)      # (2, 2, 3)
c = a.{{unsqueeze}}(0)           # (1, 3, 4)
d = c.{{squeeze}}(0)             # (3, 4)
e = a.{{T|mT}}                   # (4, 3)
```

### Distractors

- permute
- flatten
- 0

### Explain

- [[.reshape|reshape]] changes the shape while keeping the elements in order. One dimension can be `-1`, meaning "whatever makes the count work": 12 / (2 × 3) = 2.
- [[.view|view]] does the same but never copies, so it fails on some non-contiguous tensors. `reshape` copies when it has to.
- [[.unsqueeze|unsqueeze(dim)]] adds a size-1 dimension; it's the usual way to turn one sample into a batch of one.
- [[.squeeze|squeeze(dim)]] removes a size-1 dimension.
- `.T` transposes a 2-D tensor.

### Why

`reshape(3, 4)`, `-1` gets inferred as 2, `unsqueeze(0)` adds a leading dimension, `squeeze(0)` removes it, and `.T` flips rows and columns.

## Reduce along a dim {type=predict match=shape}

What is the shape of the result? Type it like `(2, 3)`.

```python
x = torch.ones(2, 3, 4)
y = x.sum(dim=1)
```

### Answer

- (2, 4)

### Explain

Reductions like `sum`, `mean`, `max` and `argmax` collapse the [[dimension]] you name with `dim=`, and it disappears from the shape: `(2, 3, 4)` with dim 1 removed is `(2, 4)`.

Add [[keepdim|keepdim=True]] to keep it as size 1, `(2, 1, 4)`. That's useful when you want to broadcast the result back against `x`, for example `x / x.sum(dim=1, keepdim=True)` to normalize.

### Why

Summing over dimension 1 removes it: `(2, 3, 4)` becomes `(2, 4)`.

## Slice a column {type=mcq}

What does `x[:, 1]` return?

```python
x = torch.arange(12).reshape(3, 4)
# tensor([[ 0,  1,  2,  3],
#         [ 4,  5,  6,  7],
#         [ 8,  9, 10, 11]])
```

### Options

- [x] `tensor([1, 5, 9])`
- [ ] `tensor([4, 5, 6, 7])`
- [ ] `tensor([[1], [5], [9]])`
- [ ] `tensor([0, 4, 8])`

### Explain

Indexing works like NumPy. Each position in the brackets addresses one dimension:

- `x[1]` → row 1: `tensor([4, 5, 6, 7])`
- `x[:, 1]` → every row, column 1: `tensor([1, 5, 9])`
- `x[:, 1:2]` → same values but keeps the dimension: shape `(3, 1)`
- `x[x > 5]` → boolean mask, a 1-D tensor of the matching values
- `x[..., -1]` → `...` means "all the leading dims", so this is the last column

An integer index removes that dimension; a slice keeps it.

### Why

`:` keeps every row, `1` picks column 1 from each: 1, 5 and 9.

## Wrong way round {type=bug}

This layer computation crashes with a shape error. Tap the line to fix.

### Code

```python
X = torch.rand(32, 10)   # 32 samples, 10 features
W = torch.rand(10, 5)    # 10 in, 5 out
b = torch.rand(5)
out = W @ X + b  #!
```

### Explain

Check the inner sizes of the matrix multiply. `W @ X` is `(10, 5) @ (32, 10)`: the inner sizes are 5 and 32, which don't match.

`X @ W` is `(32, 10) @ (10, 5)`: the inner 10s match and cancel, giving `(32, 5)`. Adding `b` of shape `(5,)` then broadcasts across all 32 rows.

The convention in PyTorch is **batch first**: samples are rows, so data goes on the left.

### Why

It should be `X @ W + b`: `(32, 10) @ (10, 5) → (32, 5)`.

## Channels first {type=predict match=shape}

Images often load as `(height, width, channels)`, but PyTorch wants channels first. What shape comes out?

```python
img = torch.rand(224, 224, 3)
img.permute(2, 0, 1).shape
```

### Answer

- (3, 224, 224)

### Explain

[[.permute|permute]] takes the **old** dimension indices in their **new** order. `permute(2, 0, 1)` means: new dim 0 is old dim 2 (channels), new dim 1 is old dim 0 (height), new dim 2 is old dim 1 (width).

Libraries like PIL, OpenCV and matplotlib use `(H, W, C)`; PyTorch convolutions expect `(C, H, W)`, plus a batch dimension in front. torchvision's `ToTensor()` does this permute for you (and scales pixels to [0, 1]).

### Why

Dimension 2 (the 3 channels) moves to the front: `(3, 224, 224)`.

# Autograd {id=autograd glyph=∇}

The magic trick behind deep learning: PyTorch records what you compute, then works out every gradient for you.

## Gradients for free {type=read}

Mark a tensor with [[requires_grad|requires_grad=True]] and PyTorch records every operation on it in a [[computational graph]]. Call [[.backward|.backward()]] on the result and the gradients appear in [[.grad|.grad]].

```python
x = torch.tensor(3.0, requires_grad=True)
y = x ** 2 + 2 * x    # y = x² + 2x
y.backward()          # compute dy/dx
print(x.grad)         # tensor(8.)
```

The derivative of x² + 2x is 2x + 2, which is 8 at x = 3. You never wrote that derivative; [[autograd]] did it.

### Explain

As you compute, each result tensor remembers the function that made it (look at `y.grad_fn`). Calling `backward()` walks that chain in reverse, applying the chain rule at each step.

In a real model, the "x" is millions of weights and "y" is the loss. One `loss.backward()` call fills every weight's `.grad` with the direction that would increase the loss. The optimizer then steps the other way.

## Your turn to differentiate {type=predict match=number}

What value ends up in `x.grad`?

```python
x = torch.tensor(2.0, requires_grad=True)
y = x ** 3
y.backward()
```

### Answer

- 12

### Explain

The derivative of x³ is 3x². At x = 2 that's 3 × 4 = 12, so `x.grad` is `tensor(12.)`.

If you want to check PyTorch against your own math, you can compare `x.grad` with the formula you derived by hand; this is a classic way to test custom layers.

### Why

d(x³)/dx = 3x² = 3 · 2² = 12.

## Gradients pile up {type=mcq}

What does this print?

```python
w = torch.tensor(1.0, requires_grad=True)
for _ in range(3):
    loss = 2 * w
    loss.backward()
print(w.grad)
```

### Options

- [x] `tensor(6.)`
- [ ] `tensor(2.)`
- [ ] `tensor(0.)`
- [ ] It raises an error

### Explain

`backward()` **adds** into `.grad`; it never overwrites it. Each call contributes d(2w)/dw = 2, and three calls make 6.

This is deliberate: it lets you accumulate gradients over several small batches when a big batch won't fit in memory. But it means a normal training loop must reset gradients every step, which is exactly what [[optimizer.zero_grad|optimizer.zero_grad()]] does.

### Why

Gradients accumulate: 2 + 2 + 2 = 6. That's why training loops call `zero_grad()`.

## Switching tracking off {type=fill}

Fill in the blanks to evaluate without tracking, cut a tensor out of the graph, and pull out a plain Python number.

### Code

```python
w = torch.randn(3, requires_grad=True)

with torch.{{no_grad}}():
    preds = w * 2      # not tracked

frozen = w.{{detach}}()  # same data, no graph
value = w.sum().{{item}}()  # a Python float
```

### Distractors

- eval
- numpy
- grad
- enable_grad

### Explain

- [[torch.no_grad|torch.no_grad()]] is a context manager: nothing computed inside it is recorded. Use it for validation, inference and manual weight updates; it saves memory and time.
- [[.detach|.detach()]] gives you a tensor sharing the same data but with no history, so gradients stop there.
- [[.item|.item()]] converts a one-element tensor to a Python number, which is what you want for logging.

A common mix-up: `model.eval()` does **not** turn off gradient tracking. It only changes how layers like Dropout behave. For evaluation you usually want both.

### Why

`no_grad` stops recording, `detach` cuts a tensor from the graph, and `item` gives a plain number.

## Who is tracked? {type=mcq}

After this code runs, which tensors have `requires_grad=True`? Select all that apply.

```python
a = torch.randn(3, requires_grad=True)
b = torch.randn(3)
c = a * b
d = b * 2
with torch.no_grad():
    e = a * 2
```

### Options

- [x] `a`
- [ ] `b`
- [x] `c`
- [ ] `d`
- [ ] `e`

### Explain

The rule: a result requires grad if **any** input requires grad, unless it was computed inside `torch.no_grad()`.

- `a`: we asked for it. It's a [[leaf tensor]].
- `b`: plain tensor, nothing to track.
- `c = a * b`: depends on `a`, so it's tracked.
- `d = b * 2`: only depends on `b`.
- `e`: depends on `a`, but was made inside `no_grad`, so it isn't.

### Why

Only `a` and anything computed from it outside `no_grad` (here `c`) are tracked.

## Backward on a vector {type=bug}

This crashes with *"grad can be implicitly created only for scalar outputs"*. Tap the line that fails.

### Code

```python
x = torch.randn(4, requires_grad=True)
y = x * 3
y.backward()  #!
print(x.grad)
```

### Explain

`backward()` with no arguments computes the gradient of a **single number**. `y` has 4 elements, so "the gradient of y" is ambiguous: which element, or which combination of them?

In training this never comes up, because the loss is already one number (losses average over the batch by default). Here you'd write `y.sum().backward()`, which gives `x.grad == tensor([3., 3., 3., 3.])`.

### Why

`y` isn't a scalar. Reduce it first, e.g. `y.sum().backward()`.

## Gradient descent by hand {type=order}

Starting from the setup below, put the lines in order to minimize `(w - 2)²` with plain gradient descent.

```python
w = torch.tensor(5.0, requires_grad=True)
lr = 0.1
```

### Code

```python
for step in range(100):
    loss = (w - 2) ** 2
    loss.backward()
    with torch.no_grad():
        w -= lr * w.grad
    w.grad.zero_()
```

### Explain

Every training loop has the same heartbeat:

1. **Forward**: compute the loss from the current weights.
2. **Backward**: `loss.backward()` fills `w.grad`.
3. **Update**: move against the gradient, inside `torch.no_grad()` so the update itself isn't recorded in the graph.
4. **Reset**: zero the gradient so the next step starts fresh.

After 100 steps, `w` is very close to 2. An [[optimizer]] packages steps 3 and 4 into `optimizer.step()` and `optimizer.zero_grad()`.

### Why

Forward, backward, update without tracking, then reset the gradient before the next round.

# Building models {id=nn glyph=nn}

`nn.Module` is how you package layers, weights and the forward computation into a reusable model.

## Your first nn.Module {type=read}

A model is a class that inherits from [[nn.Module]]. Create layers in `__init__`, and describe how data flows in [[forward]].

```python
import torch.nn as nn

class TinyNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.fc1 = nn.Linear(4, 16)
        self.fc2 = nn.Linear(16, 3)

    def forward(self, x):
        x = torch.relu(self.fc1(x))
        return self.fc2(x)

model = TinyNet()
out = model(torch.rand(8, 4))  # (8, 3)
```

Call `model(x)`, not `model.forward(x)`. Calling the module runs PyTorch's bookkeeping hooks around `forward`.

### Explain

When you assign a layer to `self.something`, `nn.Module` registers it. That's what makes `model.parameters()` find all its [[parameters|weights]], `model.to(device)` move them, and `model.state_dict()` save them.

`super().__init__()` must come first, because it sets up that registry. Between the two [[nn.Linear|Linear]] layers sits a [[ReLU]] [[activation function|activation]]: without it, two linear layers would collapse into one.

## Complete the classifier {type=fill}

Fill in the blanks to build an MNIST-style classifier: 784 pixels in, 10 classes out.

### Code

```python
class Classifier(nn.{{Module}}):
    def __init__(self):
        {{super}}().__init__()
        self.hidden = nn.{{Linear}}(784, 128)
        self.out = nn.Linear(128, 10)

    def {{forward}}(self, x):
        x = torch.{{relu}}(self.hidden(x))
        return self.out(x)
```

### Distractors

- Model
- Dense
- __call__
- softmax

### Explain

The skeleton is always the same: inherit from `nn.Module`, call `super().__init__()`, create layers, define `forward`.

Note the model returns raw scores ([[logits]]), not probabilities. There's no softmax at the end on purpose: `nn.CrossEntropyLoss` applies it internally, in a more numerically stable way.

`Dense` is the Keras name for this layer; PyTorch calls it `Linear`.

### Why

`nn.Module`, `super()`, `nn.Linear`, `forward`, and `relu` between the layers.

## Count the weights {type=predict match=number}

How many learnable numbers does this layer have?

```python
layer = nn.Linear(10, 5)
sum(p.numel() for p in layer.parameters())
```

### Answer

- 55

### Explain

[[nn.Linear|nn.Linear(10, 5)]] holds a weight matrix of shape `(5, 10)`, one row of 10 weights per output, plus a bias of shape `(5,)`.

50 + 5 = 55. The one-liner in the question is the standard way to count any model's parameters.

### Why

A 5×10 weight matrix (50) plus 5 biases = 55.

## Linear on a sequence {type=predict match=shape}

What shape does the layer output?

```python
layer = nn.Linear(20, 30)
x = torch.rand(4, 7, 20)
layer(x).shape
```

### Answer

- (4, 7, 30)

### Explain

`nn.Linear` only cares about the **last** dimension: it must equal `in_features`, and it gets replaced by `out_features`. Every leading dimension is treated as a batch.

So a batch of 4 sequences with 7 tokens of 20 features each becomes 4 × 7 × 30. That's exactly how transformers apply the same feed-forward layer to every token.

### Why

Linear maps the last dimension 20 → 30 and keeps the rest: `(4, 7, 30)`.

## Sequential shortcut {type=mcq}

Which statement about this model is true?

```python
model = nn.Sequential(
    nn.Linear(4, 16),
    nn.ReLU(),
    nn.Linear(16, 3),
)
```

### Options

- [x] `model[0]` is the first `Linear` layer
- [ ] `nn.ReLU()` has learnable parameters
- [ ] You must still write a `forward` method
- [ ] `model.parameters()` yields 3 tensors

### Explain

[[nn.Sequential]] runs its modules in order and already has a `forward`. You can index it like a list, so `model[0].weight` is the first layer's weight matrix.

ReLU is a fixed function with no parameters. The model has **4** parameter tensors: a weight and a bias for each Linear layer.

Use Sequential for straight pipelines. As soon as you need branching, skip connections or more than one input, write your own `nn.Module`.

### Why

Sequential is indexable, and only the two Linear layers carry weights (2 weights + 2 biases = 4 tensors).

## The vanishing layers {type=bug}

`print` shows `0`: the model seems to have no parameters, so the optimizer would never train anything. Tap the line responsible.

### Code

```python
class Stack(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = [nn.Linear(8, 8) for _ in range(3)]  #!

    def forward(self, x):
        for layer in self.layers:
            x = layer(x)
        return x

print(len(list(Stack().parameters())))
```

### Explain

`nn.Module` only registers layers it can see: modules assigned directly as attributes, or held inside PyTorch containers. A plain Python `list` is invisible to it.

The forward pass still runs (the layers exist), which makes this bug sneaky. But `parameters()`, `.to(device)` and `state_dict()` all skip those layers.

The fix is [[nn.ModuleList]]:

```python
self.layers = nn.ModuleList(
    nn.Linear(8, 8) for _ in range(3)
)
```

Likewise use `nn.ModuleDict` instead of a plain `dict`.

### Why

A plain list hides the layers from `nn.Module`. Wrap them in `nn.ModuleList`.

## Layer lineup {type=match}

Match each layer with what it does.

### Pairs

- `nn.Linear` :: Fully connected: x @ W.T + b
- `nn.ReLU` :: Zeroes out negative values
- `nn.Dropout` :: Randomly zeroes activations while training
- `nn.Embedding` :: Lookup table: token id → vector
- `nn.LayerNorm` :: Normalizes each sample's features

### Explain

These five cover a surprising amount of modern deep learning: a transformer block is mostly Linear layers, an activation, Dropout and LayerNorm, fed by an Embedding.

[[dropout|Dropout]] behaves differently in training and evaluation, which is why you need `model.train()` and `model.eval()`.

# Losses and optimizers {id=loss glyph=ℒ}

A loss function says how wrong the model is. An optimizer uses the gradients of that loss to make it less wrong.

## Score it, then step {type=read}

Two new objects join the model: a [[loss function]] and an [[optimizer]].

```python
model = TinyNet()
loss_fn = nn.CrossEntropyLoss()
optimizer = torch.optim.SGD(
    model.parameters(), lr=0.01)

logits = model(x)
loss = loss_fn(logits, y)

optimizer.zero_grad()  # clear old grads
loss.backward()        # compute new grads
optimizer.step()       # update weights
```

The optimizer holds a reference to the model's [[parameters]]. `step()` updates them in place using their `.grad`.

### Explain

Swapping optimizers is a one-line change, for example `torch.optim.Adam(model.parameters(), lr=1e-3)`. [[Adam]] is a forgiving default; [[SGD]] with momentum is still strong for many vision models.

The [[learning rate]] is the most important knob. If the loss explodes to `nan`, it's too high. If it barely moves, it's too low.

## Pick the loss {type=mcq}

You're predicting apartment prices in kronor (a single number per apartment). Which loss fits best?

### Options

- [x] `nn.MSELoss()`
- [ ] `nn.CrossEntropyLoss()`
- [ ] `nn.BCEWithLogitsLoss()`
- [ ] `nn.NLLLoss()`

### Explain

Rule of thumb:

| Task | Loss | Model output |
|---|---|---|
| regression | `nn.MSELoss` or `nn.L1Loss` | one number per target |
| one-of-C classes | `nn.CrossEntropyLoss` | C logits |
| yes/no, or several labels at once | `nn.BCEWithLogitsLoss` | one logit per label |

For prices, it often helps to predict the log of the price, so a 10% error on a cheap flat counts the same as a 10% error on an expensive one.

### Why

Predicting a continuous number is regression, and mean squared error is the classic regression loss.

## What goes into cross-entropy? {type=mcq}

Your model outputs a `(32, 10)` tensor for 10 classes. What should you pass as the first argument to `nn.CrossEntropyLoss`?

### Options

- [x] The raw outputs of the last Linear layer (logits)
- [ ] Softmax probabilities
- [ ] The argmax class predictions
- [ ] Sigmoid outputs

### Explain

[[nn.CrossEntropyLoss]] applies log-softmax internally and then computes the negative log-likelihood. Feeding it [[logits]] is both correct and numerically stable.

If you apply [[softmax]] first, the loss softmaxes twice: training still runs, but gradients get squashed and learning slows down, with no error to warn you.

Argmax predictions don't work at all: they're integers and carry no gradient.

### Why

Cross-entropy wants raw logits; it does the softmax itself.

## Wire up the loss {type=fill}

Finish the classification loss.

### Code

```python
loss_fn = nn.{{CrossEntropyLoss}}()
logits = model(x)        # (32, 10)
targets = torch.tensor(
    labels, dtype=torch.{{long|int64}})  # (32,)
loss = loss_fn({{logits}}, {{targets}})
```

### Distractors

- MSELoss
- float32
- softmax

### Explain

[[nn.CrossEntropyLoss|CrossEntropyLoss]] takes `(input, target)` in that order:

- input: logits, shape `(N, C)`, float
- target: class indices, shape `(N,)`, dtype `torch.long`, values in `0 … C-1`

Getting the order backwards, or passing float labels, gives confusing errors. (Newer versions also accept per-class probabilities as a float target of shape `(N, C)`, which is useful for label smoothing or distillation.)

### Why

Cross-entropy takes logits first and integer class targets (dtype long) second.

## Loss by hand {type=predict match=number}

What value does this loss have?

```python
pred = torch.tensor([2.0, 4.0])
target = torch.tensor([1.0, 1.0])
nn.MSELoss()(pred, target)
```

### Answer

- 5

### Explain

[[nn.MSELoss|MSE]] is the mean of the squared differences:

- (2 − 1)² = 1
- (4 − 1)² = 9
- mean = (1 + 9) / 2 = 5

By default losses use `reduction="mean"`. Pass `reduction="sum"` or `reduction="none"` (one loss per element) when you need something else.

### Why

The squared errors are 1 and 9, and their mean is 5.

## Who does what? {type=match}

Match each piece of the training step with its job.

### Pairs

- `optimizer.zero_grad()` :: Clears last step's gradients
- `loss.backward()` :: Computes fresh gradients
- `optimizer.step()` :: Updates the weights
- `lr` :: Sets how big each update is
- `torch.optim.Adam` :: Adapts step size per parameter

### Explain

Remember that gradients accumulate: skipping `zero_grad()` doesn't crash anything, but every update then uses the sum of all past gradients, and training goes haywire.

`backward()` computes gradients but changes no weights. `step()` changes weights but computes no gradients. Each needs the other.

# The training loop {id=loop glyph=↻}

Put it all together: batches in, loss down, repeat. Then measure honestly.

## The five-line heartbeat {type=read}

Almost every PyTorch training loop looks like this:

```python
model.train()
for epoch in range(num_epochs):
    for xb, yb in train_loader:
        preds = model(xb)           # 1 forward
        loss = loss_fn(preds, yb)   # 2 loss
        optimizer.zero_grad()       # 3 reset
        loss.backward()             # 4 backward
        optimizer.step()            # 5 update
```

An [[epoch]] is one pass over the data; each inner iteration handles one [[batch]].

### Explain

Libraries like PyTorch Lightning or Hugging Face's Trainer hide this loop, but they run exactly these steps. Knowing the raw loop makes their behaviour, and their bugs, much less mysterious.

Two habits worth adopting from day one: call `model.train()` before training and `model.eval()` before evaluating, and log `loss.item()`, not `loss`.

## Assemble the loop {type=order}

Put the lines of the training loop in a working order. Watch out: two lines don't belong.

### Code

```python
for epoch in range(num_epochs):
    for xb, yb in train_loader:
        preds = model(xb)
        loss = loss_fn(preds, yb)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
```

### Accept

```python
for epoch in range(num_epochs):
    for xb, yb in train_loader:
        optimizer.zero_grad()
        preds = model(xb)
        loss = loss_fn(preds, yb)
        loss.backward()
        optimizer.step()
```

```python
for epoch in range(num_epochs):
    for xb, yb in train_loader:
        preds = model(xb)
        optimizer.zero_grad()
        loss = loss_fn(preds, yb)
        loss.backward()
        optimizer.step()
```

### Distractors

```python
        loss.zero_grad()
        optimizer.backward()
```

### Explain

The only hard constraints: compute the loss before `backward()`, call `backward()` before `step()`, and call `zero_grad()` somewhere before `backward()`. Putting `zero_grad()` first in the loop is a very common style, and just as correct.

`loss.zero_grad()` and `optimizer.backward()` don't exist: gradients live on parameters (reset by the optimizer), and backward is called on the loss.

### Why

Forward, loss, zero the old gradients, backward, then step.

## What does eval() do? {type=mcq}

What does `model.eval()` change?

### Options

- [x] Switches layers like Dropout and BatchNorm to inference behaviour
- [ ] Turns off gradient tracking
- [ ] Freezes the weights so they can't change
- [ ] Runs the model on the validation set

### Explain

`model.eval()` sets a flag (`model.training = False`) on every submodule. Only layers that behave differently in training care about it:

- [[dropout|Dropout]] stops zeroing activations.
- BatchNorm uses its stored running statistics instead of the current batch's.

It does **not** disable autograd; for that, wrap evaluation in `torch.no_grad()`. And don't forget `model.train()` when you go back to training.

### Why

`eval()` only flips training-specific layer behaviour. Gradient tracking is controlled separately by `torch.no_grad()`.

## Measure accuracy {type=fill}

Complete the evaluation loop that computes validation accuracy.

### Code

```python
model.{{eval}}()
correct = 0
with torch.{{no_grad}}():
    for xb, yb in val_loader:
        logits = model(xb)
        preds = logits.{{argmax}}(dim=1)
        correct += (preds == yb).sum().{{item}}()
acc = correct / len(val_loader.dataset)
```

### Distractors

- train
- enable_grad
- max
- softmax

### Explain

- `model.eval()` for inference behaviour, and `torch.no_grad()` so no graph is built. Using both is standard.
- [[.argmax|argmax(dim=1)]] picks the highest-scoring class for each sample. You don't need softmax first, because softmax doesn't change which score is largest.
- `(preds == yb)` is a boolean tensor; `.sum()` counts the `True`s and `.item()` turns that into a Python int.

`logits.max(dim=1)` would return a pair, `(values, indices)`, so you'd need `.indices` from it.

### Why

`eval()` plus `no_grad()`, then `argmax` for the predicted class and `item()` to count.

## The slow leak {type=bug}

Memory use keeps climbing during training until it crashes. Tap the culprit.

### Code

```python
total_loss = 0
for xb, yb in loader:
    optimizer.zero_grad()
    loss = loss_fn(model(xb), yb)
    loss.backward()
    optimizer.step()
    total_loss += loss  #!
print(total_loss / len(loader))
```

### Explain

`loss` is a tensor attached to the [[computational graph]]. Adding it to `total_loss` makes `total_loss` a tensor that depends on **every** batch's graph, so none of them can be freed.

`loss.item()` gives a plain Python float with no history attached:

```python
total_loss += loss.item()
```

This exact pattern is in PyTorch's own FAQ about out-of-memory errors.

### Why

Accumulating the loss tensor keeps every batch's graph alive. Use `loss.item()`.

## First aid for a stuck model {type=mcq}

Your loss barely moves, even after many epochs. What's the best first sanity check?

### Options

- [x] Try to overfit a single small batch
- [ ] Train for 10× more epochs
- [ ] Add more layers
- [ ] Switch to a bigger GPU

### Explain

A working model and training loop should be able to [[overfitting|overfit]] a handful of examples almost perfectly: drive the loss near zero on, say, 8 samples. If it can't, something is broken, and more epochs or layers won't help. Common culprits:

- forgetting `zero_grad()` or `step()`
- a learning rate far too high or too low
- labels that don't match the inputs (shuffled separately?)
- softmax before `CrossEntropyLoss`
- an output layer with the wrong number of classes

This trick takes a minute and catches a huge share of bugs.

### Why

If the model can't memorize one tiny batch, the bug is in the code, not the capacity.

# Feeding data {id=data glyph=⊞}

`Dataset` describes your samples; `DataLoader` serves them in shuffled, batched tensors.

## Datasets and loaders {type=read}

A [[Dataset]] answers two questions: how many samples are there, and what is sample *i*? A [[DataLoader]] turns it into batches.

```python
from torch.utils.data import Dataset, DataLoader

class Squares(Dataset):
    def __len__(self):
        return 100

    def __getitem__(self, i):
        x = torch.tensor([float(i)])
        return x, x ** 2

loader = DataLoader(Squares(),
                    batch_size=16, shuffle=True)
xb, yb = next(iter(loader))
print(xb.shape)   # torch.Size([16, 1])
```

### Explain

The DataLoader calls `__getitem__` for each index in a batch, then *collates* the results: it stacks 16 tensors of shape `(1,)` into one `(16, 1)` tensor, and does the same for the targets.

Set `num_workers=4` (or so) to load batches in background processes; this matters when each sample involves reading and decoding an image from disk.

## Write a Dataset {type=fill}

Complete the dataset class and the loader.

### Code

```python
class PointsDataset({{Dataset}}):
    def __init__(self, X, y):
        self.X, self.y = X, y

    def {{__len__}}(self):
        return len(self.X)

    def {{__getitem__}}(self, idx):
        return self.X[idx], self.y[idx]

loader = {{DataLoader}}(PointsDataset(X, y),
    batch_size=32, shuffle={{True}})
```

### Distractors

- __iter__
- __call__
- False
- Module

### Explain

A map-style [[Dataset]] needs exactly two methods: `__len__` returns the number of samples, and `__getitem__(idx)` returns one sample, usually an `(input, target)` tuple.

For tensors already in memory there's a shortcut, `TensorDataset(X, y)`, which does exactly what this class does.

Shuffle the training loader so each epoch sees the samples in a new order.

### Why

`Dataset` needs `__len__` and `__getitem__`, and `DataLoader` batches it, shuffled for training.

## How many steps? {type=predict match=number}

How many times does `optimizer.step()` run in total?

```python
# 1000 training samples
loader = DataLoader(train_ds, batch_size=64)
for epoch in range(5):
    for xb, yb in loader:
        ...
        optimizer.step()
```

### Answer

- 80

### Explain

1000 / 64 = 15.6, so each epoch has 15 full batches plus one partial batch: 16 batches. Five epochs gives 16 × 5 = 80 steps.

`len(loader)` tells you the number of batches directly. Learning-rate schedulers and progress bars usually count in these steps.

### Why

16 batches per epoch (the last one partial) × 5 epochs = 80.

## Batch shape {type=predict match=shape}

Each item from the dataset is `(image, label)`, where `image` has shape `(1, 28, 28)`. What's the shape of `images`?

```python
loader = DataLoader(mnist, batch_size=32)
images, labels = next(iter(loader))
images.shape
```

### Answer

- (32, 1, 28, 28)

### Explain

The default collate function stacks the 32 image tensors along a new dimension 0, giving `(batch, channels, height, width)`, the layout `nn.Conv2d` expects.

The integer labels are collated into a tensor of shape `(32,)` with dtype int64, ready for `CrossEntropyLoss`.

### Why

A batch dimension of 32 is stacked in front of `(1, 28, 28)`.

## The leftover batch {type=mcq}

With 1000 samples and `batch_size=64`, how many samples are in the last batch of each epoch?

### Options

- [x] 40
- [ ] 64
- [ ] 24
- [ ] 0, it's dropped

### Explain

15 full batches use 15 × 64 = 960 samples, which leaves 1000 − 960 = 40.

Pass `drop_last=True` to skip that partial batch. That's useful when your model needs a fixed batch size, or when a tiny last batch would make BatchNorm statistics noisy.

### Why

1000 − 15 × 64 = 40 samples remain for the final batch.

## Shuffle or not? {type=mcq}

What's the usual setup?

### Options

- [x] `shuffle=True` for training, `shuffle=False` for validation
- [ ] `shuffle=True` for both
- [ ] `shuffle=False` for both
- [ ] `shuffle=False` for training, `shuffle=True` for validation

### Explain

Shuffling training data stops the model from learning the order of your dataset (for example, all the cats first, then all the dogs) and makes each epoch's batches different.

Validation only measures, so order doesn't matter. Keeping it fixed makes runs reproducible and lets you compare predictions across epochs sample by sample.

### Why

Shuffle to train, keep validation in a fixed order.

# Devices and checkpoints {id=practical glyph=GPU}

Run on a GPU, save your work, reuse pretrained models, and decode the errors you'll meet along the way.

## Move it to the GPU {type=fill}

Make this code use a GPU when one is available.

### Code

```python
device = ("cuda" if torch.cuda.{{is_available}}()
          else "cpu")
model = model.{{to}}(device)
for xb, yb in loader:
    xb = xb.to({{device}})
    yb = yb.to(device)
```

### Distractors

- available
- cuda
- gpu

### Explain

The model's parameters and every input tensor must be on the same [[device]]. The pattern is: pick a device once, move the model once, then move each batch inside the loop.

On a Mac with Apple silicon the GPU device is `"mps"`, checked with `torch.backends.mps.is_available()`. Newer PyTorch versions also offer `torch.accelerator` to pick whichever is present.

`model.to(device)` moves the module in place (and returns it). For tensors, `.to()` returns a **new** tensor, so you must assign the result.

### Why

Check `torch.cuda.is_available()`, move the model with `.to(device)`, and move every batch too.

## Device mismatch {type=bug}

This fails with *"Expected all tensors to be on the same device"*. Tap a line you could fix.

### Code

```python
device = "cuda"
model = Net().to(device)
x = torch.rand(8, 4)  #!
out = model(x)  #!
```

### Explain

`model` lives on the GPU, but `x` was created on the CPU, the default. Either fix works:

- create it on the GPU: `torch.rand(8, 4, device=device)`
- or move it before the call: `model(x.to(device))`

When you see this error, print `.device` on each tensor involved.

### Why

`x` is on the CPU while the model is on the GPU. Create it with `device=device`, or call `model(x.to(device))`.

## Save and load {type=fill}

Save the trained weights, then load them into a fresh model.

### Code

```python
torch.save(model.{{state_dict}}(), "model.pt")

model = Net()
model.{{load_state_dict}}(torch.{{load}}("model.pt"))
model.eval()
```

### Distractors

- parameters
- open
- pickle

### Explain

A [[state_dict]] is an ordinary dictionary from names to tensors, such as `"fc1.weight": tensor(...)`. Save it with `torch.save`, read it back with `torch.load`, and copy it into a freshly built model with `load_state_dict`.

To resume training later, also save `optimizer.state_dict()` and the epoch number in one dictionary. Optimizers like Adam keep their own running statistics.

### Why

`state_dict()` to save, then `torch.load` and `load_state_dict` to restore.

## Why save the state_dict? {type=mcq}

Why is saving `model.state_dict()` recommended over `torch.save(model)`?

### Options

- [x] It's just named tensors, so it doesn't break when you refactor or move your code
- [ ] It makes the model train faster
- [ ] It also stores the optimizer's state
- [ ] It compresses the weights

### Explain

`torch.save(model)` pickles the whole object, including a reference to your class's exact module path. Rename a file or move the class and the checkpoint may no longer load.

A state_dict is only names and tensors. Any code that builds a model with matching layer names can load it. It's also safer: recent PyTorch versions load with `weights_only=True` by default, which refuses arbitrary pickled objects.

### Why

Plain tensors keyed by name are portable and robust to code changes.

## Freeze the backbone {type=mcq}

You load a pretrained network and add a new classification head. What does this loop do?

```python
for p in backbone.parameters():
    p.requires_grad = False
```

### Options

- [x] The backbone gets no gradients, so only the new head learns
- [ ] It deletes the backbone's weights
- [ ] It puts the backbone into eval mode
- [ ] Gradients are computed but then ignored

### Explain

This is classic [[transfer learning]]. With [[requires_grad]] off, autograd doesn't compute gradients for those weights at all, which saves memory and time, and the optimizer skips them because their `.grad` stays `None`.

It does **not** switch the backbone to eval mode; if it has BatchNorm or Dropout layers, you decide that separately.

A common refinement: train the head first, then unfreeze the last few backbone layers and continue with a smaller learning rate.

### Why

Turning off `requires_grad` freezes those weights: no gradients, no updates.

## Error decoder {type=match}

Match each error message with its usual fix.

### Pairs

- Expected all tensors to be on the same device :: Move inputs with .to(device)
- mat1 and mat2 shapes cannot be multiplied :: Check the Linear layer's in_features
- grad can be implicitly created only for scalar outputs :: Reduce with .sum() or .mean() first
- Trying to backward through the graph a second time :: Recompute the forward pass each step
- CUDA out of memory :: Use a smaller batch size

### Explain

These five cover a large share of the errors beginners hit:

- **device**: one tensor is still on the CPU.
- **mat1 and mat2**: the message includes the shapes, such as `(32x10 and 5x10)`. The input's last size must equal the layer's `in_features`.
- **scalar outputs**: you called `backward()` on something with more than one element.
- **backward a second time**: the graph is freed after `backward()`. Usually you're reusing a tensor computed outside the loop.
- **out of memory**: smaller batches, `torch.no_grad()` during evaluation, or not keeping graphs alive (remember `loss.item()`).

# Convolutional networks {id=cnn glyph=▦}

The workhorse for images: small filters sliding over pixels, stacked into feature detectors.

## How convolutions see {type=read}

A [[convolution]] slides small [[kernel|filters]] across the image. Images are `(N, C, H, W)`: batch, [[channel|channels]], height, width.

```python
conv = nn.Conv2d(in_channels=3,
                 out_channels=16,
                 kernel_size=3,
                 stride=1, padding=1)
x = torch.rand(8, 3, 32, 32)
conv(x).shape   # torch.Size([8, 16, 32, 32])
```

The output size along height or width is:

```text
out = (in + 2·padding − kernel) // stride + 1
```

### Explain

Each of the 16 output channels has its own 3 × 3 × 3 filter: it looks at a 3×3 patch across **all** 3 input channels. Because the same filter is reused at every position, a convolution needs far fewer weights than a Linear layer on raw pixels, and it detects a pattern wherever it appears.

A typical CNN stacks conv → ReLU → pooling a few times, with height and width shrinking while channels grow, then [[torch.flatten|flattens]] and finishes with Linear layers.

## Same-size conv {type=predict match=shape}

What's the output shape?

```python
conv = nn.Conv2d(3, 16, kernel_size=3, padding=1)
x = torch.rand(8, 3, 32, 32)
conv(x).shape
```

### Answer

- (8, 16, 32, 32)

### Explain

Use the formula: (32 + 2·1 − 3) // 1 + 1 = 32. A 3×3 kernel with [[padding|padding=1]] keeps height and width the same, which is why it's such a common pairing.

The channels go from 3 to 16 because that's `out_channels`. The batch of 8 passes through untouched.

### Why

Batch stays 8, channels become 16, and padding 1 with kernel 3 keeps 32×32.

## Conv then pool {type=predict match=shape}

No padding this time, then a pooling layer. What's the final shape?

```python
conv = nn.Conv2d(1, 8, kernel_size=5)
pool = nn.MaxPool2d(2)
x = torch.rand(4, 1, 28, 28)
pool(conv(x)).shape
```

### Answer

- (4, 8, 12, 12)

### Explain

Step by step:

1. Conv: (28 + 0 − 5) // 1 + 1 = 24 → `(4, 8, 24, 24)`
2. [[pooling|MaxPool2d(2)]]: each 2×2 window becomes its max, halving height and width → `(4, 8, 12, 12)`

Tracking shapes layer by layer like this is how you work out the `in_features` of the first Linear layer after the convolutions. Or just run one dummy batch through and print the shape.

### Why

The 5×5 conv shrinks 28 to 24, then pooling halves it to 12.

## Conv parameters {type=predict match=number}

How many learnable parameters does this layer have?

```python
nn.Conv2d(3, 16, kernel_size=3)
```

### Answer

- 448

### Explain

Each output channel has one filter of size `in_channels × 3 × 3` = 27 weights, plus one bias.

- weights: 16 × 3 × 3 × 3 = 432
- biases: 16
- total: 448

Notice it doesn't depend on the image size at all; that's the efficiency of weight sharing. A Linear layer from a 32×32×3 image to just 16 outputs would need almost 50,000 weights.

### Why

16 filters × (3 × 3 × 3) weights = 432, plus 16 biases = 448.

## Build a small CNN {type=fill}

Complete this CNN for 28×28 grayscale digits.

### Code

```python
class SmallCNN(nn.Module):
    def __init__(self):
        super().__init__()
        # grayscale in, 16 filters out
        self.conv = nn.Conv2d({{1}}, 16, 3, padding=1)
        self.pool = nn.{{MaxPool2d}}(2)
        self.fc = nn.Linear(16 * 14 * 14, 10)

    def forward(self, x):     # (N, 1, 28, 28)
        x = self.pool(torch.relu(self.conv(x)))
        x = torch.{{flatten}}(x, 1)  # (N, 3136)
        return self.fc(x)
```

### Distractors

- 3
- Conv1d
- view
- 16

### Explain

- Grayscale images have **1** input channel (RGB would be 3).
- The conv keeps 28×28 (padding 1), and `MaxPool2d(2)` halves it to 14×14, so the feature map is `(N, 16, 14, 14)`.
- [[torch.flatten|torch.flatten(x, 1)]] keeps the batch dimension and merges the rest: 16 × 14 × 14 = 3136 features for the Linear layer.

`x.view(x.size(0), -1)` would also flatten, but `torch.view(...)` isn't a function.

### Why

1 input channel, `MaxPool2d` to halve the size, and `flatten(x, 1)` before the Linear layer.

## Channels in the wrong place {type=bug}

The image arrives as `(H, W, C)`. The conv crashes with *"expected input to have 3 channels, but got 64 channels instead"*. Tap the line that needs a fix.

### Code

```python
conv = nn.Conv2d(3, 32, kernel_size=3)
img = load_image()   # (64, 64, 3): H, W, C
out = conv(img.unsqueeze(0))  #!
```

### Explain

`img.unsqueeze(0)` is `(1, 64, 64, 3)`. `Conv2d` reads dimension 1 as channels, so it sees 64 channels instead of 3.

Permute to channels-first before adding the batch dimension:

```python
out = conv(img.permute(2, 0, 1).unsqueeze(0))
# (1, 3, 64, 64) → (1, 32, 62, 62)
```

### Why

Conv2d expects `(N, C, H, W)`. Permute the image to `(C, H, W)` before adding the batch dimension.

# Attention {id=attention glyph=α}

The final boss: the mechanism inside every transformer, from GPT to modern vision models. You now know enough to write it yourself.

## Tokens to vectors {type=read}

Text models first turn token ids into vectors with an [[embedding]]. Then [[attention]] lets every token look at every other token and mix in what's relevant.

```python
emb = nn.Embedding(num_embeddings=10_000,
                   embedding_dim=64)
tokens = torch.tensor([[5, 81, 2]])  # (1, 3)
x = emb(tokens)                       # (1, 3, 64)
```

Each token produces a [[query, key, value|query, a key and a value]]. Attention compares every query with every key, softmaxes the scores into weights, and takes a weighted average of the values:

```text
Attention(Q, K, V) = softmax(Q Kᵀ / √d) V
```

### Explain

An intuition: the query is what a token is looking for, the key is what it offers, and the value is what it passes along if chosen. The word "it" might send a query that matches the key of the noun it refers to, and then absorb that noun's value.

Q, K and V each come from a Linear layer applied to the same input `x` (for self-attention). The scaled dot product is just matrix multiplication plus softmax, which you already know.

## Embedding shape {type=predict match=shape}

What's the output shape?

```python
emb = nn.Embedding(10000, 512)
tokens = torch.randint(0, 10000, (8, 20))
emb(tokens).shape
```

### Answer

- (8, 20, 512)

### Explain

An [[embedding]] replaces every integer with a row of its table, so it appends one dimension of size `embedding_dim` to whatever shape you pass in.

8 sentences × 20 tokens each → 8 × 20 vectors of size 512. The table itself is a `(10000, 512)` weight matrix, learned like any other parameter.

### Why

Each of the 8 × 20 token ids becomes a 512-dimensional vector.

## Write attention {type=fill}

Implement scaled dot-product attention.

### Code

```python
import math

def attention(q, k, v):  # each (B, T, d)
    scores = q @ k.{{transpose}}(-2, -1)
    scores = scores / math.{{sqrt}}(q.size(-1))
    weights = torch.{{softmax}}(scores, dim={{-1}})
    return weights @ {{v}}
```

### Distractors

- permute
- sigmoid
- log
- 0
- k

### Explain

Line by line:

1. [[.transpose|transpose(-2, -1)]] swaps the last two dimensions of `k`: `(B, T, d)` → `(B, d, T)`. Then `q @ kᵀ` gives scores of shape `(B, T, T)`, one score per (query, key) pair.
2. Divide by √d so the scores don't grow with the vector size.
3. Softmax over the **last** dimension, so each query's weights over all keys sum to 1.
4. Weighted sum of the values: `(B, T, T) @ (B, T, d)` → `(B, T, d)`.

`permute` would need every dimension listed, and `softmax` over dim 0 would mix across the batch.

### Why

Transpose the keys, scale by √d, softmax over the key dimension, then weight the values.

## Cross-attention shapes {type=predict match=shape}

Queries and keys can come from different sequences, for example in translation. What's the shape of `scores`?

```python
q = torch.rand(2, 5, 64)   # 5 queries
k = torch.rand(2, 7, 64)   # 7 keys
scores = q @ k.transpose(-2, -1)
```

### Answer

- (2, 5, 7)

### Explain

`(2, 5, 64) @ (2, 64, 7)`: the batch of 2 is carried along, the inner 64s cancel, and you get a 5 × 7 grid: one score for every pair of a query and a key.

After softmax over the last dimension, each of the 5 queries holds a probability distribution over the 7 keys. Multiplying by `v` of shape `(2, 7, d)` gives `(2, 5, d)`: one output per query.

### Why

Batch 2, and a score for each of the 5 queries against each of the 7 keys.

## Why divide by √d? {type=mcq}

What's the point of dividing the scores by √d?

### Options

- [x] Keep dot products from growing with dimension, so softmax doesn't saturate
- [ ] Turn the scores into probabilities
- [ ] Save memory on long sequences
- [ ] It's needed for causal masking to work

### Explain

A dot product of two d-dimensional vectors with unit-variance entries has a variance of about d. With d = 512, scores can easily reach the 20s or 30s, and softmax of such large numbers becomes almost one-hot. Its gradients become tiny and learning stalls.

Dividing by √d brings the variance back to about 1. The softmax is what turns the scores into probabilities.

### Why

Scaling keeps the scores in a range where softmax still has useful gradients.

## Peek-proof attention {type=mcq}

GPT-style models use this mask before the softmax. What effect does it have?

```python
T = 4
mask = torch.triu(torch.ones(T, T),
                  diagonal=1).bool()
scores = scores.masked_fill(mask, float("-inf"))
```

### Options

- [x] Each position can only attend to itself and earlier positions
- [ ] Each position can only attend to later positions
- [ ] The diagonal is zeroed, so tokens ignore themselves
- [ ] A random 25% of the positions are dropped

### Explain

`torch.triu(..., diagonal=1)` is `True` strictly **above** the diagonal: row *i* (a query) is masked at every column *j > i* (a future key).

```text
     k0 k1 k2 k3
q0 [ .  x  x  x ]
q1 [ .  .  x  x ]
q2 [ .  .  .  x ]
q3 [ .  .  .  . ]
```

Setting those scores to −∞ makes their softmax weight exactly 0. This [[causal mask]] is what lets a language model train on every position of a sentence at once without cheating by looking ahead.

### Why

The mask hides every future key, so each token only sees itself and what came before.

## The built-in version {type=mcq}

PyTorch 2 ships a fused, memory-efficient version of the function you just wrote. Which one is it?

### Options

- [x] `torch.nn.functional.scaled_dot_product_attention`
- [ ] `torch.attention`
- [ ] `torch.nn.functional.multi_head`
- [ ] `torch.fused_softmax`

### Explain

`F.scaled_dot_product_attention(q, k, v, is_causal=True)` does the scaling, causal masking, softmax and weighted sum in one call. On supported GPUs it dispatches to fast kernels such as FlashAttention, which never materialize the full T × T score matrix.

For a full multi-head layer there's `nn.MultiheadAttention`, and `nn.TransformerEncoderLayer` wraps attention, feed-forward layers, LayerNorm and Dropout into one block.

You've gone from a single tensor to the core of a transformer. Nice work.

### Why

It's `torch.nn.functional.scaled_dot_product_attention`, available since PyTorch 2.0.

# Training like a pro {id=pro glyph=⚡}

Your loop works. Now the tricks that real training runs lean on: better optimizers, learning-rate schedules, gradient clipping, mixed precision, residual connections and `torch.compile`.

## Beyond the basic loop {type=read}

A production training loop is still the five-line heartbeat, with a few extras bolted on:

```python
optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=0.01)
scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=num_epochs)

for epoch in range(num_epochs):
    for xb, yb in train_loader:
        optimizer.zero_grad()
        with torch.autocast(device_type="cuda", dtype=torch.bfloat16):
            loss = loss_fn(model(xb), yb)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
        optimizer.step()
    scheduler.step()
```

- [[AdamW]] adds [[weight decay]] the right way.
- A [[learning rate scheduler]] lowers the [[learning rate]] as training settles.
- [[gradient clipping|Clipping]] stops one bad batch from blowing up the weights.
- [[mixed precision|Autocast]] runs the forward pass in 16-bit floats, which is faster and uses less memory.

None of these change *what* you train. They make training faster and more stable.

### Explain

Think of each extra as a fix for a specific failure:

| Extra | Fixes |
|---|---|
| AdamW | Adam's weight decay being diluted by its adaptive step sizes |
| Scheduler | A learning rate that's right early but too jumpy late |
| Clipping | Rare huge gradients ([[exploding gradients]]) |
| Autocast | Slow float32 math and running out of GPU memory |

When something goes wrong, take extras out one at a time. The plain loop from the training-loop module is always your baseline.

## Adam vs AdamW {type=mcq}

You want Adam with weight decay for a transformer. What's the difference between `Adam(..., weight_decay=0.01)` and `AdamW(..., weight_decay=0.01)`?

### Options

- [x] AdamW shrinks the weights directly; Adam adds the decay to the gradient, where its adaptive scaling weakens it
- [ ] They're identical; AdamW is just an alias kept for older code
- [ ] AdamW ignores weight decay for biases automatically
- [ ] Adam doesn't accept a `weight_decay` argument at all

### Explain

In plain Adam, `weight_decay` is added to the gradient (L2 regularization). Adam then divides every gradient by a running estimate of its size, so parameters with big gradients get *less* decay than intended.

[[AdamW]] decouples the two: it takes the normal Adam step and then separately shrinks every weight by `lr · weight_decay`. That behaves the way people expect, and it's why AdamW is the default for transformers.

Neither one skips biases on its own. If you want no decay on biases and LayerNorm weights, pass two parameter groups to the optimizer.

### Why

AdamW applies [[weight decay]] directly to the weights instead of routing it through Adam's per-parameter scaling.

## Add a schedule {type=fill}

Complete the loop so the learning rate follows a cosine curve, stepping once per epoch.

### Code

```python
optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)
scheduler = torch.optim.lr_scheduler.{{CosineAnnealingLR}}(optimizer, T_max=num_epochs)

for epoch in range(num_epochs):
    for xb, yb in train_loader:
        optimizer.zero_grad()
        loss = loss_fn(model(xb), yb)
        loss.backward()
        {{optimizer}}.step()
    {{scheduler}}.step()
```

### Distractors

- `model`
- `loss`
- `train`

### Explain

A [[learning rate scheduler]] wraps the optimizer and edits its learning rate each time you call `scheduler.step()`. `CosineAnnealingLR` glides the rate from its starting value down towards zero along half a cosine wave over `T_max` steps.

Two rules:

1. Call `optimizer.step()` before `scheduler.step()`. PyTorch warns if you swap them.
2. Step at the rhythm you chose for `T_max`. Here `T_max=num_epochs`, so the scheduler steps once per epoch, outside the batch loop. Many transformer recipes instead step every batch, with `T_max` set to the total number of batches.

Read the current rate with `scheduler.get_last_lr()`.

### Why

The optimizer steps every batch; the scheduler steps once per epoch, after the batch loop.

## Clip it {type=order}

Your loss sometimes jumps to `nan`. Build one training step that clips the gradient norm to 1.0. One line doesn't belong.

### Code

```python
optimizer.zero_grad()
loss = loss_fn(model(xb), yb)
loss.backward()
nn.utils.clip_grad_norm_(model.parameters(), 1.0)
optimizer.step()
```

### Accept

```python
loss = loss_fn(model(xb), yb)
optimizer.zero_grad()
loss.backward()
nn.utils.clip_grad_norm_(model.parameters(), 1.0)
optimizer.step()
```

### Distractors

```python
loss.clip_(max=1.0)
```

### Explain

[[gradient clipping|Clipping]] edits the gradients, so it has to happen after they exist (after `backward()`) and before they're used (before `step()`). Clip before `backward()` and there's nothing to clip yet; clip after `step()` and the damage is done.

`clip_grad_norm_` treats all the gradients as one long vector. If its length is over `max_norm`, every gradient is scaled down by the same factor, so the update keeps its direction and only gets shorter. It also returns the norm from before clipping, which is great to log: spikes there are an early warning of [[exploding gradients]].

`loss.clip_` would clamp the loss value itself, which doesn't touch the gradients at all.

### Why

Backward, then clip, then step: clipping must sit between computing the gradients and applying them.

## What does autocast do? {type=mcq}

What happens inside `with torch.autocast(device_type="cuda", dtype=torch.bfloat16):`?

### Options

- [x] Eligible operations such as matmuls and convolutions run in bfloat16; precision-sensitive ones stay in float32
- [ ] Every tensor in the model is converted to bfloat16 for good
- [ ] Gradients are computed in bfloat16 while the forward pass stays in float32
- [ ] The model's weights are quantized to 8-bit integers

### Explain

[[mixed precision|Autocast]] is a context manager that picks a dtype per operation. Matrix multiplies and convolutions, where GPUs have fast 16-bit hardware, run in the low-precision dtype. Things that suffer from rounding, such as softmax, reductions and losses, stay in float32.

The weights themselves stay float32, and nothing is permanently converted. Wrap only the forward pass and loss; `backward()` automatically reuses the dtypes chosen in the forward pass.

With `float16` instead of `bfloat16`, small gradients can underflow to zero, so you add a [[GradScaler]]:

```python
scaler = torch.amp.GradScaler()
with torch.autocast(device_type="cuda", dtype=torch.float16):
    loss = loss_fn(model(xb), yb)
scaler.scale(loss).backward()
scaler.step(optimizer)
scaler.update()
```

bfloat16 has the same exponent range as float32, so it doesn't need the scaler.

### Why

Autocast chooses a precision per operation: fast 16-bit where it's safe, float32 where it matters.

## Count the LayerNorm {type=predict match=number}

How many learnable parameters does this layer have?

```python
ln = nn.LayerNorm(512)
print(sum(p.numel() for p in ln.parameters()))
```

### Answer

- 1024

### Explain

[[nn.LayerNorm]] normalizes each sample's last dimension and then applies a learnable per-feature scale (`weight`) and shift (`bias`), so the network can undo the normalization where that helps.

Both have shape `(512,)`: 512 + 512 = 1024. That's tiny compared with a `Linear(512, 512)`, which has 262,656.

### Why

A weight and a bias of 512 each: 1024.

## Broken shortcut {type=bug}

This residual block crashes with a shape error on `x + ...`. Tap a line that causes it.

### Code

```python
class Block(nn.Module):
    def __init__(self, d=64):
        super().__init__()
        self.norm = nn.LayerNorm(d)
        self.ff = nn.Linear(d, 2 * d)  #!
        self.act = nn.GELU()

    def forward(self, x):
        return x + self.act(self.ff(self.norm(x)))
```

### Explain

A [[residual connection]] adds the block's input to its output, so the two must have the same shape. Here `x` is `(…, 64)` but `self.ff` produces `(…, 128)`, so the addition fails.

Transformer feed-forward blocks do widen, usually by 4×, but they always project back down before the residual add:

```python
self.ff = nn.Sequential(
    nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d)
)
```

Why bother with the shortcut? Gradients flow through `x + f(x)` along the `x` path untouched, so even a 100-layer stack doesn't suffer from [[vanishing gradients]].

### Why

`nn.Linear(d, 2 * d)` changes the width, so its output can't be added back to `x`.

## Which trick for which trouble? {type=match}

Match each technique with the problem it solves.

### Pairs

- Gradient clipping :: A single batch sends the loss to nan
- LR warmup :: Wild updates in the first few hundred steps
- Mixed precision :: Training is slow and runs out of GPU memory
- Weight decay :: Weights grow large and the model overfits
- Residual connections :: Early layers of a deep net barely learn

### Explain

- [[gradient clipping|Clipping]] caps the size of every update.
- [[warmup|Warmup]] keeps the learning rate tiny while optimizer statistics like Adam's running averages are still unreliable.
- [[mixed precision|Mixed precision]] halves activation memory and uses fast 16-bit hardware.
- [[weight decay|Weight decay]] keeps weights small, a mild form of regularization.
- [[residual connection|Residual connections]] give gradients a direct path back to early layers.

### Why

Each trick targets one failure: instability, early chaos, speed and memory, overfitting, and fading gradients.

## Compile it {type=mcq}

You add `model = torch.compile(model)` before training. Which statement is true?

### Options

- [x] The first forward pass is slow while kernels are generated; later calls are often faster
- [ ] The model now runs in C++, so you can no longer use `.backward()`
- [ ] Outputs change slightly, because compilation retrains the weights
- [ ] It only works on CPU

### Explain

[[torch.compile]] traces your Python `forward` into a graph and generates optimized code for it, mostly by fusing many small operations into fewer, bigger GPU kernels. It's still the same model: autograd, `state_dict()` and the optimizer all work as before.

Compiling takes time on the first call, and again whenever input shapes change in a way it hasn't seen. So it pays off for long training runs, not for quick experiments. If something misbehaves, remove the one line and you're back to plain eager PyTorch.

That's the whole quest: tensors, autograd, modules, training loops, data, devices, CNNs, attention and the tricks that make real training runs work. Go build something.

### Why

Compilation costs time up front and usually pays it back with faster steps. Results and APIs stay the same.
