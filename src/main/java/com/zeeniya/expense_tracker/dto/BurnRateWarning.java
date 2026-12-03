package com.zeeniya.expense_tracker.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public class BurnRateWarning {
    private final BigDecimal monthlyBudget;
    private final BigDecimal spentSoFar;
    private final BigDecimal dailyAverage;
    private final BigDecimal projectedTotal;
    private final boolean overBudget;
    private final boolean isBudgetSet;
    private final BigDecimal requiredDailyAverage;
    private final boolean hasAnomaly;
    private final String anomalyMessage;
    // the day the server worked this out on, so screens use the same month
    private final LocalDate today;


    public BurnRateWarning(BigDecimal monthlyBudget, BigDecimal spentSoFar, BigDecimal dailyAverage, BigDecimal projectedTotal, boolean overBudget, boolean budgetSet, BigDecimal requiredDailyAverage, boolean hasAnomaly, String anomalyMessage) {
        this(monthlyBudget, spentSoFar, dailyAverage, projectedTotal, overBudget, budgetSet, requiredDailyAverage, hasAnomaly, anomalyMessage, LocalDate.now());
    }

    public BurnRateWarning(BigDecimal monthlyBudget, BigDecimal spentSoFar, BigDecimal dailyAverage, BigDecimal projectedTotal, boolean overBudget, boolean budgetSet, BigDecimal requiredDailyAverage, boolean hasAnomaly, String anomalyMessage, LocalDate today) {
        this.monthlyBudget = monthlyBudget;
        this.spentSoFar = spentSoFar;
        this.dailyAverage = dailyAverage;
        this.projectedTotal = projectedTotal;
        this.overBudget = overBudget;
        this.isBudgetSet = budgetSet;
        this.requiredDailyAverage = requiredDailyAverage;
        this.hasAnomaly = hasAnomaly;
        this.anomalyMessage = anomalyMessage;
        this.today = today;
    }

    public BigDecimal getMonthlyBudget() {
        return monthlyBudget;
    }

    public BigDecimal getSpentSoFar() {
        return spentSoFar;
    }

    public BigDecimal getDailyAverage() {
        return dailyAverage;
    }

    public BigDecimal getProjectedTotal() {
        return projectedTotal;
    }

    public boolean isOverBudget() {
        return overBudget;
    }

    public boolean isBudgetSet() { return isBudgetSet; }

    public BigDecimal getRequiredDailyAverage() { return requiredDailyAverage; }

    public boolean isHasAnomaly() { return hasAnomaly; }

    public String getAnomalyMessage() { return anomalyMessage; }
    public LocalDate getToday() { return today; }
}

