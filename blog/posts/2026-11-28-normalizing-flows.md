## 0. Push-forward {#push-forward}

Everything starts from the push-forward. Given \(z \sim \mu\) and a map \(T\), the law of \(x = T(z)\) is written \(T_\#\mu\):

$$
(T_\#\mu)(B) := \mu(T^{-1}(B)), \qquad T^{-1}(B) = \{z : T(z) \in B\}
$$

In words: the probability that \(x\) lands in \(B\) equals the probability that \(z\) lands in the preimage of \(B\). The definition is the one in [Generative Models 1 §1](/notes/gans/#1-random-variable-push-forward).

<figure class="viz anim" data-anim="normalizing-flows:pushforward"></figure>

## 1. From push-forward to density {#density}

A push-forward tells us how to sample. For MLE we also need the density of \(x\). Let \(z \sim \mu\), let \(f_\theta : \mathbb{R}^D \to \mathbb{R}^D\) be a diffeomorphism, that is, invertible and differentiable with a differentiable inverse, and let \(p_\theta = (f_\theta)_\#\mu\). By definition,

$$
p_\theta(B) = \mu(f_\theta^{-1}(B)) = \int_{f_\theta^{-1}(B)} \mu(z)\,dz.
$$

Substituting \(z = f_\theta^{-1}(x)\) moves the integral back to \(x\) space, and the density falls out:

$$
p_\theta(B) = \int_B \mu(f_\theta^{-1}(x))\,\big|\det J_{f_\theta^{-1}}(x)\big|\,dx
\quad\Longrightarrow\quad
p_\theta(x) = \mu(f_\theta^{-1}(x))\,\big|\det J_{f_\theta^{-1}}(x)\big|
$$

So the density at \(x\) is \(\mu(z)\) times the change in volume \(|\det J_{f^{-1}}(x)|\), where \(\det J_{f^{-1}}(x) = 1/\det J_f(z)\).

With a density in hand we can train directly. MLE ≃ \(\min_\theta \mathrm{KL}(q \,\|\, p_\theta)\) ([Generative Models 1 §4](/notes/gans/#4-mle-min-kl)), with \(q\) the data distribution, and \(p_\theta\) is known once \(z \sim \mathcal{N}\):

$$
\Longleftrightarrow\ \max_\theta\ \mathbb{E}_{x\sim q}\big[\log p_\theta(x)\big], \qquad
\log p_\theta(x) = \log \mu(f_\theta^{-1}(x)) + \log\big|\det J_{f^{-1}}(x)\big|
$$

[§4 there](/notes/gans/#4-mle-min-kl) ends on "needs explicit \(p_\theta\); push-forward models only give samples". A flow fills that gap: it samples, and it also gives the density.

## 2. Compositions {#compositions}

One \(f\) is not very expressive, so stack \(K\) of them. The push-forward of a composition acts layer by layer, which is \((f\circ \mathsf{X})_\#\mu = f_\#[\mathsf{X}_\#\mu]\) from [Generative Models 1 §2](/notes/gans/#2-function-distribution):

$$
(f_K \circ \cdots \circ f_1)_\#\mu = (f_K)_\# \cdots (f_1)_\#\mu
$$

The log-density becomes a sum of per-layer log dets:

$$
\log p_\theta(x) = \log \mu(z_0) - \sum_{k=1}^{K} \log\big|\det J_{f_k}(z_{k-1})\big|
$$

The same chain runs in two directions, and both come back again and again below:

- **Generation direction** (forward, inference): \(z_0 \sim \mathcal{N}(0, I) \to z_1 \to \cdots \to z_K\), used to sample.
- **Normalization direction** (backward, training): \(z_K \to z_0\), which pushes data back to the Gaussian and gives the likelihood.

## 3. What one layer needs {#one-layer}

Now look at a single layer \(f_k\). It has to do three things at once:

- **Be invertible**, or there is no \(f^{-1}\).
- **Be cheap.** For a general matrix, \(\det J\) costs \(O(n^3)\) and so does the inverse; and a neural net is nonlinear, so its inverse usually has no closed form. A triangular Jacobian brings \(\det\) down to \(O(n)\) and the inverse to \(O(n^2)\).
- **Be expressive** enough that a stack of layers can fit \(p_{\text{data}}\).

The first two together ask for a triangular Jacobian.

## 4. Autoregressive flows {#autoregressive}

How do we make the Jacobian lower-triangular? Autoregression: dimension \(i\) depends only on the dimensions before it. Here \(i \in [\![1, n]\!]\) indexes dimensions, not layers.

$$
\left(\frac{\partial x_i}{\partial z_j}\right)_k =
\begin{pmatrix} \checkmark & & \\ \checkmark & \checkmark & \\ \checkmark & \checkmark & \checkmark \end{pmatrix},
\qquad \left(\frac{\partial x_i}{\partial z_j}\right)_k = 0 \ \text{ if } i < j
$$

The simplest example is an affine autoregressive map, with neural nets \(s_{i,k}\) and \(t_{i,k}\):

$$
x_{i,k} = z_{i,k} \cdot e^{s_{i,k}(z_{<i,k})} + t_{i,k}(z_{<i,k})
$$

The diagonal entries are exactly \(e^{s}\), so the log det is a sum of \(s\):

$$
\left(\frac{\partial x_i}{\partial z_i}\right)_k = e^{s_{i,k}(z_{<i,k})}
\qquad\Longrightarrow\qquad
\log\big|\det J_f(z)\big| = \sum_{i}^{n} s_i(z_{<i})
$$

We never differentiate or invert \(s\) and \(t\), so they can be networks of any complexity.

The catch is that the \(z_{i,k}\) cannot be computed in parallel: recovering \(z\) from \(x\), dimension \(i\) needs \(z_{<i}\), so it goes one dimension at a time. The fix is the coupling layer.

## 5. Coupling layers {#coupling}

Split one layer's \(z_k \in \mathbb{R}^n\) into two parts, \(z_k = [z_{k,A}, z_{k,B}]\) with \(A = [1:a]\) and \(B = [a+1:n]\). \(A\) passes through unchanged, and \(B\) gets an affine map computed from \(A\):

$$
z_{k+1,A} = z_{k,A}, \qquad
z_{k+1,B} = z_{k,B} \odot e^{s(z_{k,A})} + t(z_{k,A})
$$

Instead of one pair \(s_i, t_i\) per dimension, there is now a single pair \(s, t\). The inverse is one step as well:

$$
z_{k,A} = z_{k+1,A}, \qquad z_{k,B} = \big[z_{k+1,B} - t(z_{k,A})\big] \odot e^{-s(z_{k,A})}
$$

Both directions run in parallel. The price is that the split between \(A\) and \(B\) cannot stay the same in every layer; otherwise \(A\) is never touched and stays Gaussian from start to end. Adjacent layers therefore swap \(A\) and \(B\).

<figure class="viz anim" data-anim="normalizing-flows:coupling"></figure>

## 6. IAF vs. MAF {#iaf-maf}

Back to the autoregressive flow of §4. It comes in two forms, which differ in which side \(s_i, t_i\) read. The form in §4 reads the input and is IAF, the Inverse Autoregressive Flow; the form that reads the output is MAF, the Masked Autoregressive Flow.

**Generation direction**

$$
\begin{aligned}
\text{IAF:}\quad & z_{k,i} = z_{k-1,i} \cdot e^{s_i(z_{k-1,<i})} + t_i(z_{k-1,<i}) && \text{parallel} \\
\text{MAF:}\quad & z_{k,i} = z_{k-1,i} \cdot e^{s_i(z_{k,<i})} + t_i(z_{k,<i}) && \text{serial}
\end{aligned}
$$

**Normalization direction**

$$
\begin{aligned}
\text{IAF:}\quad & z_{k-1,i} = \big(z_{k,i} - t_i(z_{k-1,<i})\big)\, e^{-s_i(z_{k-1,<i})} && \text{serial} \\
\text{MAF:}\quad & z_{k-1,i} = \big(z_{k,i} - t_i(z_{k,<i})\big)\, e^{-s_i(z_{k,<i})} && \text{parallel}
\end{aligned}
$$

Whichever flow reads the known side runs in parallel: IAF samples fast and evaluates the likelihood slowly, and MAF is the other way round.

<figure class="viz anim" data-anim="normalizing-flows:iafmaf"></figure>

Training needs the likelihood, which runs in the normalization direction, so training uses MAF. It has to compute every \(s_i(z_{k,<i})\), and \(z_k\) is the known data. Running the network once per \(i\) is too slow, so one forward pass outputs every \(s_i\) while making sure output \(i\) sees only \(z_{k,<i}\). That is a causal mask, so we use a causal Transformer. This is TarFlow.

## 7. TarFlow {#tarflow}

TarFlow is MAF with a causal Transformer, applied to image patches. First patchify a \(C \times H \times W\) image into \(S \times S\) patches:

- the number of tokens is \(N = HW / S^2\);
- each token is \(z_{k,i} \in \mathbb{R}^D\) with \(D = CS^2\), \(i \in [\![1, N]\!]\).

<figure class="viz anim" data-anim="normalizing-flows:patchify"></figure>

### 7.1 Normalization direction (\(z_K \to z_0\))

Each layer first applies a permutation \(\pi_k\), \(\tilde z_k = \pi_k(z_k)\), and then a MAF-style affine map:

$$
z_{k-1,0} = \tilde z_{k,0}, \qquad
z_{k-1,i} = \big(\tilde z_{k,i} - \mu_i(\tilde z_{k,<i})\big) \odot e^{-\alpha_i(\tilde z_{k,<i})}, \quad i \ge 1
$$

The first token passes through; every other token is transformed with \(\mu_i, \alpha_i\) computed from all the tokens before it. Every layer except \(\pi^0\), the identity, uses the reverse permutation, so adjacent layers read the sequence left to right and right to left in turn. This is the same idea as swapping \(A\) and \(B\) in a coupling layer.

The loss is the \(-\log p_\theta(x)\) of §2 without the constant. The first term comes from the Gaussian prior and the second is the log det:

$$
\mathcal{L} = \frac12 \|z\|^2 + \sum_k \sum_{i \ge 1} \sum_{j=1}^{D} \alpha_{i,j}(\tilde z_{k,<i})
$$

\(\mu\) and \(\alpha\) are initialized to 0 in every layer, so each layer starts as the identity.

### 7.2 Generation direction

Generation inverts the map:

$$
\tilde z_{k,i} = z_{k-1,i} \odot e^{\alpha_i} + \mu_i
$$

\(\mu_i\) and \(\alpha_i\) need the freshly generated \(\tilde z_{k,<i}\), so each layer takes \(N\) serial steps. This is the cost of MAF: one pass to train, \(N\) passes to sample.

Inside one layer, with \(N = 1024\) and \(D = 12\):

- \(\tilde z_k\): \(1024 \times 12\);
- → Linear (\(12 \to 768\)) + positional embedding + class embedding, randomly dropped out in training;
- → causal Transformer, giving \(h\): \(1024 \times 768\);
- → a head outputs \(\vec\mu\) and \(\vec\alpha\), each \(1024 \times 12\), with \((\mu_i, \alpha_i) = \mathrm{head}(h_{i-1})\).

The head reads \(h_{i-1}\), not \(h_i\), so the parameters at position \(i\) see only the tokens before \(i\). In the normalization direction the same parameters give

$$
z_{k-1,i} = (\tilde z_{k,i} - \mu_i) \odot e^{-\alpha_i}
$$

<figure class="viz anim" data-anim="normalizing-flows:tarflow"></figure>

### 7.3 Score estimation

In training, Gaussian noise is added to the data: \(y = x + \varepsilon\), \(\varepsilon \sim \mathcal{N}(0, \sigma^2 I)\). The model learns the noisy distribution and samples noisy \(y\), so generation also needs \(\mathbb{E}[x \mid y]\). Tweedie's formula gives it:

$$
\mathbb{E}[x \mid y] = y + \sigma^2 \underbrace{\nabla_y \log p(y)}_{\text{score}}
$$

A flow computes \(\log p_{\text{model}}(y)\) exactly, and its gradient in \(y\) is the score, so denoising needs no extra network:

1. draw \(z \sim p_0\);
2. set \(y = f(z)\);
3. take \(x = y + \sigma^2 \nabla_y \log p_{\text{model}}(y)\).

Compare VSD and DMD in [Generative Models 3](/notes/distillation/#bilevel-training), which train a separate fake-score network \(s_\zeta\).

<figure class="viz anim" data-anim="normalizing-flows:tweedie"></figure>

### 7.4 Guidance

Classifier-free guidance acts directly on each step's \(\mu\) and \(\alpha\):

$$
\hat\mu_i = (1+w)\,\mu_i(c) - w\,\mu_i(\varnothing), \qquad
\hat\alpha_i = (1+w)\,\alpha_i(c) - w\,\alpha_i(\varnothing)
$$

The unconditional \(\varnothing\) comes from the random dropout of the class embedding above.

## 8. STARFlow {#starflow}

[STARFlow](https://arxiv.org/abs/2506.06276) (Gu et al., NeurIPS 2025) takes TarFlow to high resolution. It makes four changes.

**Stacked AFs are universal approximators.** A stack of autoregressive flows can approximate any continuous density. [Generative Models 1 §3](/notes/gans/#3-theorem-representation-through-push-forward) only says some \(f\) with \(f_\#P = Q\) exists; this result says that this concrete family is enough. It needs \(T \ge 3\) blocks, each of \(D\) autoregressive steps, with the ordering alternating between blocks. Why three:

- \(T = 1\): every conditional is a single Gaussian;
- \(T = 2\): the first \(D-1\) coordinates are already infinite Gaussian mixtures, but the last, \(y_D = \mu(\varnothing) + \sigma(\varnothing)\, z_D\), stays unimodal;
- \(T = 3\): the third block gives the last coordinate a random input as well.

**A deep-shallow architecture.** TarFlow makes every block equally deep, yet the useful compute sits in the top few blocks. STARFlow uses one deep block of \(l\) layers plus \(T-1\) shallow blocks of 2 layers each, \(L = l + 2(T-1)\). The deep block acts like a Gaussian language model that generates from noise; the shallow blocks act like a learned image tokenizer that refines. Class or text conditioning and guidance enter the deep block only. On ImageNet, \(l = 18\), \(T = 6\) and the width is 2048, 1.4B parameters in all.

**Modelling in a VAE latent.** TarFlow works in pixel space. STARFlow uses a frozen pretrained autoencoder that maps \(256^2\) to \(32^2\), with noisy latents \(\tilde x \sim \mathcal{N}(\mathcal{E}(x), \sigma_L^2 I)\), \(\sigma_L = 0.3\). Denoising skips the Tweedie step of [§7.3](#tarflow): the decoder is fine-tuned to decode noisy latents directly, \(\min_\phi \mathcal{L}\big(\mathcal{D}(\tilde x; \phi), x\big)\) with \(\mathcal{L} = \mathcal{L}_{2} + \mathcal{L}_{\text{LPIPS}} + \beta\,\mathcal{L}_{\text{GAN}}\). On ImageNet 256 this takes FID from 2.96 to 2.40.

**Guidance on the score.** The target is CFG at the level of the score, with \(\sigma = e^{\alpha}\):

$$
\nabla_x \log \tilde p_c = \nabla_x \log p_c + \omega\big(\nabla_x \log p_c - \nabla_x \log p_u\big)
$$

Each step's conditional is Gaussian, so this has a closed form. With \(s = \sigma_c^2 / \sigma_u^2\):

$$
\tilde\mu_c = \mu_c + \frac{\omega s}{1 + \omega - \omega s}\,(\mu_c - \mu_u), \qquad
\tilde\sigma_c = \frac{\sigma_c}{\sqrt{1 + \omega - \omega s}}
$$

Clipping \(s\) to \([0, 1]\) keeps the denominator \(\ge 1\), so it never turns negative. When \(\sigma_c = \sigma_u\), \(s = 1\) and this reduces to the CFG on \(\mu\) alone of [§7.4](#tarflow). TarFlow's version dips and then spikes in FID as \(\omega\) grows; the new one stays flat over a wider range of \(\omega\).

Results: ImageNet 256² FID 2.40 and 512² FID 3.00 at 1.4B; text-to-image uses T5-XL as the text encoder, at 3.8B.

## 9. iTARFlow {#itarflow}

TarFlow and STARFlow both train at a single fixed noise level, which pulls two ways at once (the noise dilemma). With little noise, images carry too much high-frequency detail, and the likelihood is unbounded, so training is unstable. With a lot of noise, Tweedie returns the posterior mean, a smoothed reconstruction, so images come out blurry.

[iTARFlow](https://arxiv.org/abs/2604.20041) (Chen et al., 2026) trains over a whole range of noise levels instead. The noise is \(t\varepsilon\) with \(\varepsilon \sim \mathcal{N}(0, I)\) and \(t \sim U[t_m, t_n]\), so \(x_t = x + t\varepsilon\). One network is conditioned on \(t\) through an embedding of \(\log t\), as in EDM, and at every \(t\) it still maximizes the exact likelihood of the noisy data, weighted by \(\gamma_t = t\):

$$
\min_\theta\ \mathbb{E}_{t,\, x_t}\big[-\gamma_t \log p_\theta(x_t, t)\big]
$$

\(t_m = 0.01\), and \(t_n\) is tuned by hand: 0.3 at 64², 0.5 at 128², and at 256² 0.7 in pixels or 0.5 in latents.

Sampling has two stages. **Stage one** works like STARFlow: start from \(\mathcal{N}(0, I)\) and generate \(x_{t_n}\) patch by patch at the largest noise level, in the generation direction of [§7.2](#tarflow). CFG is applied in this stage only. **Stage two** solves an ODE in \(t\), denoising in several steps:

$$
dx_t = -t\,\nabla_x \log p_\theta(x_t, t)\,dt, \qquad t: t_n \to t_m
$$

The whole image moves at once, and the score is the gradient of the same flow, with no extra network. This is the VE [PF-ODE](/notes/distillation/#pf-ode) with \(\sigma(t) = t\): \(f = 0\), \(g_t^2 = 2t\). A single Euler step from \(t\) to 0 gives \(\Delta x = t^2 \nabla \log p\), which is exactly the one-step Tweedie of §7.3. TarFlow's denoising is thus a one-step approximation of this ODE, and iTARFlow takes several steps. In practice 5 steps already look right and 10 give the best FID.

Results (FID, TarFlow → iTARFlow): ImageNet 64² 2.66 → 1.68, 128² 5.03 → 2.44, 256² in pixels 5.56 → 3.32; 256² in latents 2.32, against 2.40 for STARFlow.

## 10. Normalizing Flow Maps (★) {#nfm}

[Normalizing Flow Maps](https://arxiv.org/abs/2610.22711) (Ruscio et al., 2026) join normalizing flows to flow maps. Recall the flow map of the PF-ODE:

$$
\Psi_{s\to t}(x_s) = x_s + \int_s^t v^\star(x_\tau, \tau)\,d\tau
$$

It satisfies:

- \(\Psi_{s\to s} = \mathrm{Id}\);
- \(\Psi_{u\to t} \circ \Psi_{s\to u} = \Psi_{s\to t}\);
- \(\Psi_{t\to s} = \Psi_{s\to t}^{-1}\);
- \((\Psi_{s\to t})_\# p_s = p_t\).

This is the oracle flow map of [Generative Models 3 · PF-ODE](/notes/distillation/#pf-ode). The last two properties say it is invertible and a push-forward, so a normalizing flow is a natural way to parameterize it. The Flow map row in the figure below is the \(G_\theta(x, s, t)\) of [flow-map-level distillation](/notes/distillation/#generalized-objective-for-flow-map-level-distillation) in that note.

<figure class="viz anim" data-anim="normalizing-flows:nfm"></figure>

NFM approximates \(\Psi\) with an iTARFlow. The paper flips the time convention used above: 1 is noise, 0 is data, and the map is written \(f_{s,t}\) with \(t < s\). There are three ways to feed \((s, t)\) to the network:

- **\((s, t)\) as conditioning that modulates \(\mu, \alpha\)**: \(f_k(x) = \big(x_k - (s-t)\,\mu_k(x_{<k}, s, t)\big) \odot e^{-(s-t)\,\alpha_k(x_{<k}, s, t)}\). The factor \(s-t\) makes \(f_{s,s} = \mathrm{Id}\).
- **Denoiser**: \(f_{s,t}(x) = \frac{t}{s}\,x + \frac{s-t}{s}\,\delta_{s,t}(x)\), where \(\delta\) is an iTARFlow. Since \(f_{t,0} = \delta_{t,0}\), the endpoint map is an NF.
- **\((s, t)\) as plain input**: \(f_{s,t}(x) = \Phi_\theta(x, s, t)\). It is invertible for each \((s, t)\), but \(f_{s,s} = \mathrm{Id}\) is not enforced.

There are also two ways to train:

- **NFM-R** (pointwise): \(\ell_2\) regression along \(x_s = (1-s)x_0 + s x_1\), as in flow-map distillation. Multi-step samples lose their density.
- **NFM-D** (distributional): make the push-forward through \(f_{1,t}\) match \(p_t\), which is the MLE of [§1](#density) done once per \(t\):

  $$
  \mathcal{L}_D = \mathbb{E}_{t,\, x_t}\Big[\tfrac12 \big\|f_{1,t}^{-1}(x_t)\big\|^2 - \log\big|\det \partial_{x_t} f_{1,t}^{-1}(x_t)\big|\Big]
  $$

Results: ImageNet 64² FID drops from 4.89 for iTARFlow to 3.60 for NFM-R (127M), and on Boltzmann generators for peptides NFMs beat earlier NFs.

## 11. NFWM {#nfwm}

The last paper brings flows to world models: [Normalizing Flows are Capable World Models](https://arxiv.org/abs/2611.33872) (Li et al., 2026). The idea is to take a TarFlow and replace its prior \(\mathcal{N}(0, I)\) with a conditional predictor.

<figure><img src="/assets/img/posts/nf/nfwm-fig2-method.png" alt="NFWM paper, Figure 2: LeWM and NFWM side by side" loading="lazy"><figcaption>Figure 2 of the paper. (a) LeWM: latent regression (MSE) plus SIGReg against collapse. (b) NFWM: an invertible encoder \(f_\theta\) and a conditional density, trained together by exact NLL, with \(\log|\det J_{f_\theta}|\) in the loss.</figcaption></figure>

The model has two parts.

**The encoder** \(z_t = \mathrm{Enc}_\theta(o_t)\) is invertible, so the representation keeps all the information in the observation. The encoder is itself a TarFlow, and \(z_t\) has the dimension of \(o_t\); Gaussian noise is added as in TarFlow, so the likelihood is that of the noisy observations. Compare the [Contrastive World Model](/notes/contrastive-world-model/#overview), which removes the pixel decoder and keeps only what the task needs: the opposite extreme.

**The predictor** \(p_\phi(z_{t+1} \mid z_t, e_{a_t}, h_t)\) is a Transformer that outputs a diagonal Gaussian, \((\mu_{t+1}, \sigma_{t+1}) = \mathrm{Pred}_\phi(z_t, e_{a_t}, h_t)\). Here \(h_t = (z_0, a_0, \dots, z_{t-1}, a_{t-1})\) is the whole history and \(e_{a_t} = \mathrm{MLP}(a_t)\); compare \(h\) in the CWM note, [What is \(h\)](/notes/contrastive-world-model/#what-is-hh-and-what-is-it-for). All patches of a frame are predicted in parallel; making the prediction autoregressive within a frame as well is about 22× slower.

Together the two parts are the change of variables of [§1](#density), with \(\mu\) replaced by a conditional predictor:

$$
p_{\theta,\phi}(o_{t+1} \mid o_{\le t}, a_{\le t}) = p_\phi(z_{t+1} \mid z_t, e_{a_t}, h_t)\, \big|\det J_{\mathrm{Enc}_\theta}(o_{t+1})\big|
$$

The loss is its negative log, training the encoder and the predictor together:

$$
\mathcal{L}_{\text{nll}} = -\log p_\phi(z_{t+1} \mid z_t, e_{a_t}, h_t) - \log\big|\det J_{\mathrm{Enc}_\theta}(o_{t+1})\big|
$$

The Jacobian term does the important work. JEPA-style latent regression admits a constant solution (collapse) and needs a regularizer such as SIGReg or inverse dynamics to prevent it; see [the JEPA comparison in the CWM note](/notes/contrastive-world-model/#relation-to-jepa-how-to-avoid-collapse-without-pixels). The \(\log|\det J|\) term rules out a constant representation outright, so no extra anti-collapse term is needed. Invertibility keeps the information, though; it does not decide which differences dominate Euclidean distance in the latent.

Planning works in two ways:

- with a reward, CEM over sampled rollouts maximizes \(\mathbb{E}\big[R(\hat z_{t+1:t+H}, a_{t:t+H})\big]\), executes the first action, then replans;
- with a goal observation \(o_g\), it minimizes \(\big\|\mu_{\text{final}}(a) - \mathrm{Enc}_\theta(o_g)\big\|^2\).

Because the encoder is invertible, imagined trajectories decode straight to frames through \(\mathrm{Enc}_\theta^{-1}\). On Flappy Bird, trained by likelihood alone, reward-based planning passes 100 pipes in all ten games.
