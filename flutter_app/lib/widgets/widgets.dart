import 'package:flutter/material.dart';

import '../services/demo_data.dart';
import '../theme.dart';

/// A selectable option card used across the journey steps.
class OptionCard extends StatelessWidget {
  final bool selected;
  final VoidCallback onTap;
  final Widget child;

  const OptionCard({
    super.key,
    required this.selected,
    required this.onTap,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: selected ? AppColors.green : AppColors.border,
            width: selected ? 2 : 1,
          ),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: AppColors.green.withValues(alpha: 0.15),
                    blurRadius: 12,
                    offset: const Offset(0, 4),
                  ),
                ]
              : null,
        ),
        padding: const EdgeInsets.all(16),
        child: child,
      ),
    );
  }
}

/// Pill toggle (e.g. Exact bill / Estimated bill, Residential / Business).
class PillToggle<T> extends StatelessWidget {
  final List<(T, String)> options;
  final T value;
  final ValueChanged<T> onChanged;

  const PillToggle({
    super.key,
    required this.options,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFE8EDF3),
        borderRadius: BorderRadius.circular(999),
      ),
      padding: const EdgeInsets.all(4),
      child: Row(
        children: options.map((opt) {
          final selected = opt.$1 == value;
          return Expanded(
            child: GestureDetector(
              onTap: () => onChanged(opt.$1),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: BoxDecoration(
                  color: selected ? Colors.white : Colors.transparent,
                  borderRadius: BorderRadius.circular(999),
                  boxShadow: selected
                      ? [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.08),
                            blurRadius: 6,
                            offset: const Offset(0, 2),
                          ),
                        ]
                      : null,
                ),
                child: Text(
                  opt.$2,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                    color: selected ? AppColors.navy : AppColors.muted,
                  ),
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}

/// Stepper header used at the top of the journey: "Step X of 6 · Title"
/// plus a progress bar and numbered dots.
class StepperHeader extends StatelessWidget {
  final int step; // 1-based
  final List<String> titles;

  const StepperHeader({super.key, required this.step, required this.titles});

  @override
  Widget build(BuildContext context) {
    final progress = titles.length > 1 ? (step - 1) / (titles.length - 1) : 1.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Step $step of ${titles.length} · ${titles[step - 1]}',
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: AppColors.muted,
          ),
        ),
        const SizedBox(height: 10),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: progress,
            minHeight: 6,
            backgroundColor: AppColors.border,
            valueColor: const AlwaysStoppedAnimation<Color>(AppColors.green),
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            for (var i = 0; i < titles.length; i++) ...[
              _StepDot(
                index: i + 1,
                done: i + 1 < step,
                current: i + 1 == step,
              ),
              if (i < titles.length - 1)
                Expanded(
                  child: Container(
                    height: 2,
                    color: i + 1 < step ? AppColors.green : AppColors.border,
                  ),
                ),
            ],
          ],
        ),
      ],
    );
  }
}

class _StepDot extends StatelessWidget {
  final int index;
  final bool done;
  final bool current;

  const _StepDot({required this.index, required this.done, required this.current});

  @override
  Widget build(BuildContext context) {
    final bg = done || current ? AppColors.green : Colors.white;
    return Container(
      width: 30,
      height: 30,
      decoration: BoxDecoration(
        color: bg,
        shape: BoxShape.circle,
        border: Border.all(
          color: done || current ? AppColors.green : AppColors.border,
          width: 2,
        ),
      ),
      alignment: Alignment.center,
      child: done
          ? const Icon(Icons.check, size: 16, color: Colors.white)
          : Text(
              '$index',
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: current ? Colors.white : AppColors.muted,
              ),
            ),
    );
  }
}

/// Supplier grid with plain coloured dots and full names — exactly like the
/// website (no logo tiles).
class SupplierGrid extends StatelessWidget {
  final List<SupplierEntry> suppliers;
  final String? selected;
  final ValueChanged<String> onSelected;

  const SupplierGrid({
    super.key,
    required this.suppliers,
    required this.selected,
    required this.onSelected,
  });

  @override
  Widget build(BuildContext context) {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        childAspectRatio: 2.6,
      ),
      itemCount: suppliers.length,
      itemBuilder: (context, i) {
        final s = suppliers[i];
        final isSelected = selected == s.name;
        return OptionCard(
          selected: isSelected,
          onTap: () => onSelected(s.name),
          child: Row(
            children: [
              Container(
                width: 14,
                height: 14,
                decoration: BoxDecoration(
                  color: colorFromHex(s.colorHex),
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      s.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy,
                      ),
                    ),
                    Text(
                      s.tag,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 11, color: AppColors.muted),
                    ),
                  ],
                ),
              ),
              if (isSelected)
                const Icon(Icons.check_circle, size: 18, color: AppColors.green),
            ],
          ),
        );
      },
    );
  }
}

/// Small info / note box used for rates notes and demo-mode notices.
class NoteBox extends StatelessWidget {
  final String text;
  final IconData icon;
  final Color? background;

  const NoteBox({
    super.key,
    required this.text,
    this.icon = Icons.info_outline,
    this.background,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background ?? AppColors.blueSoft,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: AppColors.blue),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(fontSize: 13, color: AppColors.navy, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}
