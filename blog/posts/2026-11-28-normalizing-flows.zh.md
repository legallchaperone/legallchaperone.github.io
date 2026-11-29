## 0. Push-forward {#push-forward}

一切从 push-forward 开始。给定 \(z \sim \mu\) 和映射 \(T\)，\(x = T(z)\) 的分布记作 \(T_\#\mu\)：

$$
(T_\#\mu)(B) := \mu(T^{-1}(B)), \qquad T^{-1}(B) = \{z : T(z) \in B\}
$$

翻译成人话：\(x\) 落在 \(B\) 上的概率，等于 \(z\) 落在 \(B\) 的原像上的概率。定义和 [Generative Models 1 §1](/notes/gans/#1-random-variable-push-forward) 一样。

<figure class="viz anim" data-anim="normalizing-flows:pushforward"></figure>

## 1. 从 push-forward 到密度 {#density}

Push-forward 只告诉我们怎么采样；要做 MLE，还得知道 \(x\) 的密度。设 \(z \sim \mu\)，\(f_\theta : \mathbb{R}^D \to \mathbb{R}^D\) 是一个 diffeomorphism，即可逆、可微、逆也可微，\(p_\theta = (f_\theta)_\#\mu\)。按定义，

$$
p_\theta(B) = \mu(f_\theta^{-1}(B)) = \int_{f_\theta^{-1}(B)} \mu(z)\,dz.
$$

换元 \(z = f_\theta^{-1}(x)\)，把积分搬回 \(x\) 空间，密度就出来了：

$$
p_\theta(B) = \int_B \mu(f_\theta^{-1}(x))\,\big|\det J_{f_\theta^{-1}}(x)\big|\,dx
\quad\Longrightarrow\quad
p_\theta(x) = \mu(f_\theta^{-1}(x))\,\big|\det J_{f_\theta^{-1}}(x)\big|
$$

也就是说，\(x\) 处的密度等于 \(\mu(z)\) 乘上体积的伸缩 \(|\det J_{f^{-1}}(x)|\)，其中 \(\det J_{f^{-1}}(x) = 1/\det J_f(z)\)。

密度有了，就能直接训练。MLE ≃ \(\min_\theta \mathrm{KL}(q \,\|\, p_\theta)\)（见 [Generative Models 1 §4](/notes/gans/#4-mle-min-kl)），\(q\) 是数据分布；取 \(z \sim \mathcal{N}\) 时 \(p_\theta\) 是已知的：

$$
\Longleftrightarrow\ \max_\theta\ \mathbb{E}_{x\sim q}\big[\log p_\theta(x)\big], \qquad
\log p_\theta(x) = \log \mu(f_\theta^{-1}(x)) + \log\big|\det J_{f^{-1}}(x)\big|
$$

[那篇 §4](/notes/gans/#4-mle-min-kl) 的最后一句是「需要显式的 \(p_\theta\)，push-forward 模型只给样本」。Flow 正好补上了这一块：既能采样，也能算密度。

## 2. 多层复合 {#compositions}

单个 \(f\) 的表达力有限，那就叠 \(K\) 个。Push-forward 对复合逐层作用，即 [Generative Models 1 §2](/notes/gans/#2-function-distribution) 的 \((f\circ \mathsf{X})_\#\mu = f_\#[\mathsf{X}_\#\mu]\)：

$$
(f_K \circ \cdots \circ f_1)_\#\mu = (f_K)_\# \cdots (f_1)_\#\mu
$$

于是 log-density 变成逐层 log det 的和：

$$
\log p_\theta(x) = \log \mu(z_0) - \sum_{k=1}^{K} \log\big|\det J_{f_k}(z_{k-1})\big|
$$

同一串映射有两个方向，后面会反复用到：

- **Generation direction**（forward，inference）：\(z_0 \sim \mathcal{N}(0, I) \to z_1 \to \cdots \to z_K\)，用来采样。
- **Normalization direction**（backward，training）：\(z_K \to z_0\)，把数据推回高斯，用来算 likelihood。

## 3. 一层要满足什么 {#one-layer}

下面单独看一层 \(f_k\)。它要同时做到三件事：

- **可逆**，否则没有 \(f^{-1}\)。
- **好算**。一般矩阵的 \(\det J\) 是 \(O(n^3)\)，求逆也是 \(O(n^3)\)；何况 NN 是非线性的，逆通常没有闭式。若 Jacobian 是三角的，\(\det\) 只要 \(O(n)\)，求逆 \(O(n^2)\)。
- **够 expressive**，叠起来能拟合 \(p_{\text{data}}\)。

前两条合起来，就是让 Jacobian 变成三角的。

## 4. Autoregressive {#autoregressive}

怎么让 Jacobian 是下三角的？Autoregressive：第 \(i\) 维只依赖它前面的维度。注意这里 \(i \in [\![1, n]\!]\) 索引的是维度，不是层。

$$
\left(\frac{\partial x_i}{\partial z_j}\right)_k =
\begin{pmatrix} \checkmark & & \\ \checkmark & \checkmark & \\ \checkmark & \checkmark & \checkmark \end{pmatrix},
\qquad \left(\frac{\partial x_i}{\partial z_j}\right)_k = 0 \ \text{ if } i < j
$$

最简单的例子是仿射自回归，\(s_{i,k}\)、\(t_{i,k}\) 是 NN：

$$
x_{i,k} = z_{i,k} \cdot e^{s_{i,k}(z_{<i,k})} + t_{i,k}(z_{<i,k})
$$

对角元正好是 \(e^{s}\)，所以 log det 就是 \(s\) 的和：

$$
\left(\frac{\partial x_i}{\partial z_i}\right)_k = e^{s_{i,k}(z_{<i,k})}
\qquad\Longrightarrow\qquad
\log\big|\det J_f(z)\big| = \sum_{i}^{n} s_i(z_{<i})
$$

既不用对 \(s, t\) 求导，也不用求它们的逆，所以 \(s, t\) 想用多复杂的网络都行。

问题在于 \(z_{i,k}\) 不能并行算：从 \(x\) 反推 \(z\) 时，第 \(i\) 维要用到 \(z_{<i}\)，只能一维一维来。怎么办？Coupling layer。

## 5. Coupling layer {#coupling}

把一层的 \(z_k \in \mathbb{R}^n\) 切成两部分，\(z_k = [z_{k,A}, z_{k,B}]\)，\(A = [1:a]\)，\(B = [a+1:n]\)。\(A\) 原样通过，\(B\) 用 \(A\) 做仿射变换：

$$
z_{k+1,A} = z_{k,A}, \qquad
z_{k+1,B} = z_{k,B} \odot e^{s(z_{k,A})} + t(z_{k,A})
$$

本来每一维各有一对 \(s_i, t_i\)，现在只剩一对 \(s, t\)。反过来也是一步：

$$
z_{k,A} = z_{k+1,A}, \qquad z_{k,B} = \big[z_{k+1,B} - t(z_{k,A})\big] \odot e^{-s(z_{k,A})}
$$

两个方向都能并行。代价是 \(A, B\) 的划分不能每层都一样，不然 \(A\) 那部分从头到尾没被动过，一直是高斯。所以相邻层要交换 \(A\) 和 \(B\)。

<figure class="viz anim" data-anim="normalizing-flows:coupling"></figure>

## 6. IAF 与 MAF {#iaf-maf}

回到第 4 节的 autoregressive flow。它有两种写法，区别在于 \(s_i, t_i\) 读的是哪一侧的变量。第 4 节那种读输入，叫 IAF（Inverse Autoregressive Flow）；读输出的叫 MAF（Masked Autoregressive Flow）。

**Generation direction**

$$
\begin{aligned}
\text{IAF:}\quad & z_{k,i} = z_{k-1,i} \cdot e^{s_i(z_{k-1,<i})} + t_i(z_{k-1,<i}) && \text{并行} \\
\text{MAF:}\quad & z_{k,i} = z_{k-1,i} \cdot e^{s_i(z_{k,<i})} + t_i(z_{k,<i}) && \text{串行}
\end{aligned}
$$

**Normalization direction**

$$
\begin{aligned}
\text{IAF:}\quad & z_{k-1,i} = \big(z_{k,i} - t_i(z_{k-1,<i})\big)\, e^{-s_i(z_{k-1,<i})} && \text{串行} \\
\text{MAF:}\quad & z_{k-1,i} = \big(z_{k,i} - t_i(z_{k,<i})\big)\, e^{-s_i(z_{k,<i})} && \text{可并行}
\end{aligned}
$$

谁读已知的一侧，谁就能并行：IAF 生成快、算 likelihood 慢，MAF 正好反过来。

<figure class="viz anim" data-anim="normalizing-flows:iafmaf"></figure>

训练要算 likelihood，走 normalization direction，所以训练选 MAF。这时要算出所有 \(s_i(z_{k,<i})\)，而 \(z_k\) 就是已知的数据。对每个 \(i\) 各跑一次网络太慢，那就一次前向输出所有 \(s_i\)，同时保证第 \(i\) 个输出只看到 \(z_{k,<i}\)。这正是 causal mask，于是直接用 causal Transformer。这就是 TarFlow。

## 7. TarFlow {#tarflow}

TarFlow 可以看成 MAF 加 causal Transformer，作用在图像 patch 上。先把 \(C \times H \times W\) 的图按 \(S \times S\) patchify：

- token 数 \(N = HW / S^2\)；
- 每个 token \(z_{k,i} \in \mathbb{R}^D\)，\(D = CS^2\)，\(i \in [\![1, N]\!]\)。

<figure class="viz anim" data-anim="normalizing-flows:patchify"></figure>

### 7.1 Normalization direction（\(z_K \to z_0\)）

每层先做一次 permutation \(\pi_k\)，\(\tilde z_k = \pi_k(z_k)\)，再做 MAF 式的仿射变换：

$$
z_{k-1,0} = \tilde z_{k,0}, \qquad
z_{k-1,i} = \big(\tilde z_{k,i} - \mu_i(\tilde z_{k,<i})\big) \odot e^{-\alpha_i(\tilde z_{k,<i})}, \quad i \ge 1
$$

第一个 token 原样通过，其余 token 用它前面所有 token 算出的 \(\mu_i, \alpha_i\) 来变换。除了 \(\pi^0\) 是 identity，其余各层都用 reverse permutation：相邻层交替从左往右、从右往左读序列，和 coupling layer 交换 \(A, B\) 是同一个道理。

Loss 就是第 2 节的 \(-\log p_\theta(x)\) 去掉常数。第一项来自高斯先验，第二项是 log det：

$$
\mathcal{L} = \frac12 \|z\|^2 + \sum_k \sum_{i \ge 1} \sum_{j=1}^{D} \alpha_{i,j}(\tilde z_{k,<i})
$$

每层的 \(\mu, \alpha\) 初始化为 0，即一开始每层都是 identity。

### 7.2 Generation direction

反过来生成：

$$
\tilde z_{k,i} = z_{k-1,i} \odot e^{\alpha_i} + \mu_i
$$

\(\mu_i, \alpha_i\) 要用到刚生成的 \(\tilde z_{k,<i}\)，所以每层要串行 \(N\) 步。这是 MAF 的代价：训练一次前向，采样要 \(N\) 次。

一层内部的结构，以 \(N = 1024\)，\(D = 12\) 为例：

- \(\tilde z_k\)：\(1024 \times 12\)
- → Linear（\(12 \to 768\)）+ positional embedding + class embedding（训练时随机 dropout）
- → causal Transformer，得到 \(h\)：\(1024 \times 768\)
- → head 输出 \(\vec\mu\)、\(\vec\alpha\)，各 \(1024 \times 12\)，其中 \((\mu_i, \alpha_i) = \mathrm{head}(h_{i-1})\)

head 读的是 \(h_{i-1}\) 而不是 \(h_i\)，这样位置 \(i\) 的参数只看得到 \(i\) 之前的 token。Normalization 时再用这组参数算

$$
z_{k-1,i} = (\tilde z_{k,i} - \mu_i) \odot e^{-\alpha_i}
$$

<figure class="viz anim" data-anim="normalizing-flows:tarflow"></figure>

### 7.3 Score estimation

训练时给数据加高斯噪声，\(y = x + \varepsilon\)，\(\varepsilon \sim \mathcal{N}(0, \sigma^2 I)\)。模型学到的是带噪数据的分布，采出来的 \(y\) 也带噪，所以生成时还要算 \(\mathbb{E}[x \mid y]\)。Tweedie 公式给出：

$$
\mathbb{E}[x \mid y] = y + \sigma^2 \underbrace{\nabla_y \log p(y)}_{\text{score}}
$$

Flow 的 \(\log p_{\text{model}}(y)\) 精确可算，对 \(y\) 求导就是 score，所以去噪不需要额外的网络：

1. 采 \(z \sim p_0\)；
2. 令 \(y = f(z)\)；
3. 取 \(x = y + \sigma^2 \nabla_y \log p_{\text{model}}(y)\)。

对比 [Generative Models 3](/notes/distillation/#bilevel-training) 里的 VSD/DMD：它们要另训一个 fake score 网络 \(s_\zeta\)。

<figure class="viz anim" data-anim="normalizing-flows:tweedie"></figure>

### 7.4 Guidance

Classifier-free guidance 直接加在每一步的 \(\mu, \alpha\) 上：

$$
\hat\mu_i = (1+w)\,\mu_i(c) - w\,\mu_i(\varnothing), \qquad
\hat\alpha_i = (1+w)\,\alpha_i(c) - w\,\alpha_i(\varnothing)
$$

无条件的 \(\varnothing\) 来自上面 class embedding 的随机 dropout。

## 8. STARFlow {#starflow}

[STARFlow](https://arxiv.org/abs/2506.06276)（Gu et al., NeurIPS 2025）把 TarFlow 推到了高分辨率，主要做了四件事。

**Stacked AF 是 universal approximator。** 叠起来的 autoregressive flow 能逼近任意连续密度。[Generative Models 1 §3](/notes/gans/#3-theorem-representation-through-push-forward) 只说存在某个 \(f\) 使 \(f_\#P = Q\)；这里说的是，这一族具体的模型就够用。条件是至少 \(T \ge 3\) 个 block，每个 block 做 \(D\) 步 autoregressive，相邻 block 顺序交替。为什么要 3 个：

- \(T = 1\)：每个条件分布都只是一个 Gaussian；
- \(T = 2\)：前 \(D-1\) 维已经是 Gaussian 的无穷混合，但最后一维 \(y_D = \mu(\varnothing) + \sigma(\varnothing)\, z_D\) 仍是单峰；
- \(T = 3\)：第三个 block 让最后一维也拿到了随机输入。

**Deep-shallow 架构。** TarFlow 每个 block 一样深，但有效的计算集中在最上面几个 block。STARFlow 改成一个 \(l\) 层的深 block 加 \(T-1\) 个 2 层的浅 block，\(L = l + 2(T-1)\)。深 block 像一个 Gaussian language model，从噪声生成；浅 block 像一个学出来的 image tokenizer，负责细化。class / text 条件和 guidance 都只进深 block。ImageNet 上取 \(l = 18\)，\(T = 6\)，width 2048，共 1.4B。

**在 VAE latent 里建模。** TarFlow 直接在 pixel space 上做；STARFlow 用一个冻结的预训练 autoencoder，把 \(256^2\) 压到 \(32^2\)，latent 加噪 \(\tilde x \sim \mathcal{N}(\mathcal{E}(x), \sigma_L^2 I)\)，\(\sigma_L = 0.3\)。去噪也不走 [7.3 节](#tarflow)的 Tweedie，而是 fine-tune decoder，让它直接从带噪 latent 解码：\(\min_\phi \mathcal{L}\big(\mathcal{D}(\tilde x; \phi), x\big)\)，\(\mathcal{L} = \mathcal{L}_{2} + \mathcal{L}_{\text{LPIPS}} + \beta\,\mathcal{L}_{\text{GAN}}\)。ImageNet 256 上 FID 由此从 2.96 降到 2.40。

**在 score 上做 guidance。** 目标是 score 层面的 CFG，记 \(\sigma = e^{\alpha}\)：

$$
\nabla_x \log \tilde p_c = \nabla_x \log p_c + \omega\big(\nabla_x \log p_c - \nabla_x \log p_u\big)
$$

每步的条件分布都是 Gaussian，所以有闭式解。记 \(s = \sigma_c^2 / \sigma_u^2\)：

$$
\tilde\mu_c = \mu_c + \frac{\omega s}{1 + \omega - \omega s}\,(\mu_c - \mu_u), \qquad
\tilde\sigma_c = \frac{\sigma_c}{\sqrt{1 + \omega - \omega s}}
$$

\(s\) 截断到 \([0, 1]\)，分母就 \(\ge 1\)，不会变负。\(\sigma_c = \sigma_u\) 时 \(s = 1\)，退化成 [7.4 节](#tarflow)那条只对 \(\mu\) 做的 CFG。TarFlow 那条在 \(\omega\) 大时 FID 先降后猛升，新的在更宽的 \(\omega\) 范围内都平稳。

结果：ImageNet 256² FID 2.40，512² FID 3.00（1.4B）；text-to-image 用 T5-XL 做 text encoder，3.8B。

## 9. iTARFlow {#itarflow}

TarFlow 和 STARFlow 都只用一个固定的噪声水平，这会两头为难（noise dilemma）。噪声小，高频细节过多，而且 likelihood 没有上界，训练不稳；噪声大，Tweedie 给的是后验均值，一种平滑的重建，图会糊。

[iTARFlow](https://arxiv.org/abs/2604.20041)（Chen et al., 2026）的办法是在一整段噪声水平上一起训练。噪声写成 \(t\varepsilon\)，\(\varepsilon \sim \mathcal{N}(0, I)\)，\(t \sim U[t_m, t_n]\)，即 \(x_t = x + t\varepsilon\)。同一个网络以 \(t\) 为条件（\(\log t\) 的 embedding，同 EDM）；每个 \(t\) 上优化的仍是带噪数据的精确 likelihood，权重 \(\gamma_t = t\)：

$$
\min_\theta\ \mathbb{E}_{t,\, x_t}\big[-\gamma_t \log p_\theta(x_t, t)\big]
$$

\(t_m = 0.01\)，\(t_n\) 是经验调的：64² 取 0.3，128² 取 0.5，256² 取 0.7（pixel）或 0.5（latent）。

采样分两个阶段。**一阶段**和 STARFlow 类似：从 \(\mathcal{N}(0, I)\) 出发，在最大噪声 \(t_n\) 上逐 patch 生成 \(x_{t_n}\)，即 [7.2 节](#tarflow)的 generation direction。CFG 只加在这一阶段。**二阶段**沿 \(t\) 解一个 ODE，多步去噪：

$$
dx_t = -t\,\nabla_x \log p_\theta(x_t, t)\,dt, \qquad t: t_n \to t_m
$$

整张图一起动，score 由同一个 flow 求导得到，不需要额外网络。这其实就是 \(\sigma(t) = t\) 的 VE [PF-ODE](/notes/distillation/#pf-ode)：\(f = 0\)，\(g_t^2 = 2t\)。从 \(t\) 到 0 只走一步 Euler，\(\Delta x = t^2 \nabla \log p\)，正好是 7.3 节的一步 Tweedie。所以 TarFlow 的去噪是这条 ODE 的一步近似，iTARFlow 把它拆成了多步。实际 5 步画面就够，10 步 FID 最好。

结果（FID，TarFlow → iTARFlow）：ImageNet 64² 2.66 → 1.68，128² 5.03 → 2.44，256² pixel 5.56 → 3.32；256² latent 2.32（STARFlow 2.40）。

## 10. Normalizing Flow Maps (★) {#nfm}

[Normalizing Flow Maps](https://arxiv.org/abs/2610.22711)（Ruscio et al., 2026）把 normalizing flow 和 flow map 接到了一起。先回忆 PF-ODE 的 flow map：

$$
\Psi_{s\to t}(x_s) = x_s + \int_s^t v^\star(x_\tau, \tau)\,d\tau
$$

它满足：

- \(\Psi_{s\to s} = \mathrm{Id}\)；
- \(\Psi_{u\to t} \circ \Psi_{s\to u} = \Psi_{s\to t}\)；
- \(\Psi_{t\to s} = \Psi_{s\to t}^{-1}\)；
- \((\Psi_{s\to t})_\# p_s = p_t\)。

这就是 [Generative Models 3 · PF-ODE](/notes/distillation/#pf-ode) 里的 oracle flow map。后两条说它可逆，而且是一个 push-forward，那它天然就可以用 normalizing flow 来参数化。下图 Flow map 那行就是那篇 [flow-map-level distillation](/notes/distillation/#generalized-objective-for-flow-map-level-distillation) 里的 \(G_\theta(x, s, t)\)。

<figure class="viz anim" data-anim="normalizing-flows:nfm"></figure>

NFM 用 iTARFlow 来近似 \(\Psi\)。论文的时间约定和上面相反：1 是噪声，0 是数据，映射写作 \(f_{s,t}\)，\(t < s\)。\((s, t)\) 有三种放进网络的方式：

- **\((s, t)\) 作为条件，调制 \(\mu, \alpha\)**：\(f_k(x) = \big(x_k - (s-t)\,\mu_k(x_{<k}, s, t)\big) \odot e^{-(s-t)\,\alpha_k(x_{<k}, s, t)}\)。乘上 \(s-t\) 保证了 \(f_{s,s} = \mathrm{Id}\)。
- **Denoiser**：\(f_{s,t}(x) = \frac{t}{s}\,x + \frac{s-t}{s}\,\delta_{s,t}(x)\)，\(\delta\) 是一个 iTARFlow。\(f_{t,0} = \delta_{t,0}\)，所以端点就是一个 NF。
- **\((s, t)\) 直接作为输入**：\(f_{s,t}(x) = \Phi_\theta(x, s, t)\)。对每个 \((s, t)\) 都可逆，但不保证 \(f_{s,s} = \mathrm{Id}\)。

训练也有两种：

- **NFM-R**（pointwise）：沿 \(x_s = (1-s)x_0 + s x_1\) 做 \(\ell_2\) 回归，就是 flow-map distillation 的做法。多步采样时 density 就没了。
- **NFM-D**（distributional）：让 \(f_{1,t}\) push forward 出的分布匹配 \(p_t\)，相当于在每个 \(t\) 上做一遍[第 1 节](#density)的 MLE：

  $$
  \mathcal{L}_D = \mathbb{E}_{t,\, x_t}\Big[\tfrac12 \big\|f_{1,t}^{-1}(x_t)\big\|^2 - \log\big|\det \partial_{x_t} f_{1,t}^{-1}(x_t)\big|\Big]
  $$

结果：ImageNet 64² FID 从 iTARFlow 的 4.89 降到 NFM-R 的 3.60（127M）；Boltzmann generator（peptide）上也超过了之前的 NF。

## 11. NFWM {#nfwm}

最后一篇把 flow 用到了 world model 上：[Normalizing Flows are Capable World Models](https://arxiv.org/abs/2611.33872)（Li et al., 2026）。思路是拿一个 TarFlow，把它的先验 \(\mathcal{N}(0, I)\) 换成一个条件的 predictor。

<figure><img src="/assets/img/posts/nf/nfwm-fig2-method.png" alt="NFWM 论文 Figure 2：LeWM 与 NFWM 的结构对比" loading="lazy"><figcaption>论文 Figure 2。(a) LeWM：latent regression（MSE）加 SIGReg 防 collapse。(b) NFWM：可逆 encoder \(f_\theta\) 和条件密度一起，用 exact NLL 训练，\(\log|\det J_{f_\theta}|\) 进 loss。</figcaption></figure>

模型有两部分。

**Encoder** \(z_t = \mathrm{Enc}_\theta(o_t)\) 可逆，所以表示保留了观测的全部信息。Encoder 本身就是一个 TarFlow，\(z_t\) 和 \(o_t\) 同维；和 TarFlow 一样要加高斯噪声，所以 likelihood 是加噪后观测的分布。对比 [Contrastive World Model](/notes/contrastive-world-model/#overview)：那里去掉了 pixel decoder，只保留和任务有关的信息，正好是另一个极端。

**Predictor** \(p_\phi(z_{t+1} \mid z_t, e_{a_t}, h_t)\) 是一个 Transformer，输出对角 Gaussian：\((\mu_{t+1}, \sigma_{t+1}) = \mathrm{Pred}_\phi(z_t, e_{a_t}, h_t)\)。\(h_t = (z_0, a_0, \dots, z_{t-1}, a_{t-1})\) 是全部历史，\(e_{a_t} = \mathrm{MLP}(a_t)\)；可以对比 CWM 那篇里的 \(h\)（[What is \(h\)](/notes/contrastive-world-model/#what-is-hh-and-what-is-it-for)）。一帧里所有 patch 并行预测；如果帧内也做 autoregressive，要慢约 22 倍。

两部分合起来，就是[第 1 节](#density)的 change of variables，只是 \(\mu\) 换成了条件的 predictor：

$$
p_{\theta,\phi}(o_{t+1} \mid o_{\le t}, a_{\le t}) = p_\phi(z_{t+1} \mid z_t, e_{a_t}, h_t)\, \big|\det J_{\mathrm{Enc}_\theta}(o_{t+1})\big|
$$

Loss 就是它的负对数，encoder 和 predictor 一起训：

$$
\mathcal{L}_{\text{nll}} = -\log p_\phi(z_{t+1} \mid z_t, e_{a_t}, h_t) - \log\big|\det J_{\mathrm{Enc}_\theta}(o_{t+1})\big|
$$

Jacobian 这一项很关键。JEPA 式的 latent regression 有常数解（collapse），要靠 SIGReg 或 inverse dynamics 这类正则来防，见 [CWM 里和 JEPA 的比较](/notes/contrastive-world-model/#relation-to-jepa-how-to-avoid-collapse-without-pixels)。而 \(\log|\det J|\) 直接排除了常数表示，不需要额外的 anti-collapse 项。不过可逆只保证信息不丢，并不决定 latent 里的欧氏距离由哪些差异主导。

Planning 有两种用法：

- 有 reward 时，用 CEM 在采样的 rollout 上最大化 \(\mathbb{E}\big[R(\hat z_{t+1:t+H}, a_{t:t+H})\big]\)，执行第一个动作后重新规划；
- 有目标观测 \(o_g\) 时，最小化 \(\big\|\mu_{\text{final}}(a) - \mathrm{Enc}_\theta(o_g)\big\|^2\)。

因为 encoder 可逆，想象出来的轨迹可以直接用 \(\mathrm{Enc}_\theta^{-1}\) 解码成画面来看。Flappy Bird 上只用 likelihood 训练，reward planning 十局全部过了 100 根柱子。
