package com.zeeniya.expense_tracker.service;

import com.zeeniya.expense_tracker.dto.BurnRateWarning;
import com.zeeniya.expense_tracker.dto.UnusualExpense;
import com.zeeniya.expense_tracker.entity.AlertType;
import com.zeeniya.expense_tracker.entity.BudgetAlert;
import com.zeeniya.expense_tracker.entity.User;
import com.zeeniya.expense_tracker.exception.ResourceNotFoundException;
import com.zeeniya.expense_tracker.repository.BudgetAlertRepository;

import com.zeeniya.expense_tracker.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class BudgetAlertService {

    private static final Logger log = LoggerFactory.getLogger(BudgetAlertService.class);

    private final BudgetAlertRepository budgetAlertRepository;
    private final ExpenseService expenseService;
    private final UserRepository userRepository;

    public BudgetAlertService(BudgetAlertRepository budgetAlertRepository, ExpenseService expenseService, UserRepository userRepository) {
        this.budgetAlertRepository = budgetAlertRepository;
        this.expenseService = expenseService;
        this.userRepository = userRepository;
    }

    @Scheduled(cron = "0 0 8 * * *")          //scheduled method calling normal method
    public void checkBurnRateAndCreateAlertsForAllUsers() {
        List<User> allUsers = userRepository.findAll();
        // one user's error shouldn't stop the check for everyone else
        for (User user : allUsers) {
            try {
                checkBurnRateAndCreateAlert(user);
            } catch (RuntimeException e) {
                log.error("Alert check failed for user {}", user.getId(), e);
            }
        }
    }

    // over budget: one per month, removed if the pace drops back under the budget
    // unusual expense: one per expense, removed if it's deleted or no longer unusual
    // a dismissed alert is never created again
    @Transactional
    public void checkBurnRateAndCreateAlert(User currentUser) {
        YearMonth currentMonth = YearMonth.now();
        Long userId = currentUser.getId();
        List<BudgetAlert> activeAlerts = budgetAlertRepository.findByMonthAndDismissedFalseAndUserId(currentMonth, userId);

        BurnRateWarning burnRate = expenseService.getBurnRate(currentUser);
        if (burnRate.isOverBudget()) {
            String message = "You're projected to spend Rs." + burnRate.getProjectedTotal()
                    + " this month, over your budget of Rs." + burnRate.getMonthlyBudget() + "!";
            if (!budgetAlertRepository.existsByMonthAndTypeAndUserId(currentMonth, AlertType.OVER_BUDGET, userId)) {
                save(new BudgetAlert(currentMonth, AlertType.OVER_BUDGET, message, null), currentUser);
            } else {
                // an active alert keeps the latest numbers
                for (BudgetAlert alert : activeAlerts) {
                    if (alert.getType() == AlertType.OVER_BUDGET && !message.equals(alert.getMessage())) {
                        alert.setMessage(message);
                        budgetAlertRepository.save(alert);
                    }
                }
            }
        } else {
            for (BudgetAlert alert : activeAlerts) {
                if (alert.getType() == AlertType.OVER_BUDGET) {
                    budgetAlertRepository.delete(alert);
                }
            }
        }

        Map<Long, String> unusualMessages = new HashMap<>();
        for (UnusualExpense unusual : expenseService.getUnusualExpenses(currentUser)) {
            Long expenseId = unusual.getExpense().getId();
            unusualMessages.put(expenseId, unusual.getMessage());
            if (!budgetAlertRepository.existsByTypeAndExpenseIdAndUserId(AlertType.UNUSUAL_EXPENSE, expenseId, userId)) {
                save(new BudgetAlert(currentMonth, AlertType.UNUSUAL_EXPENSE, unusual.getMessage(), expenseId), currentUser);
            }
        }
        // active ones keep the latest numbers too
        for (BudgetAlert alert : activeAlerts) {
            if (alert.getType() != AlertType.UNUSUAL_EXPENSE) {
                continue;
            }
            String message = unusualMessages.get(alert.getExpenseId());
            if (message == null) {
                budgetAlertRepository.delete(alert);
            } else if (!message.equals(alert.getMessage())) {
                alert.setMessage(message);
                budgetAlertRepository.save(alert);
            }
        }

        userRepository.updateAlertsCheckedAt(userId, LocalDateTime.now());
    }

    private void save(BudgetAlert alert, User user) {
        alert.setUser(user);
        budgetAlertRepository.save(alert);
    }

    //alert banner goes away when dismissed
    public List<BudgetAlert> getActiveAlerts(User currentUser) {
        YearMonth currentMonth = YearMonth.now();
        return budgetAlertRepository.findByMonthAndDismissedFalseAndUserId(currentMonth, currentUser.getId());
    }

    public void dismissAlert(Long id, User currentUser) {
        BudgetAlert alert = budgetAlertRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Alert not found with ID " + id));
        alert.setDismissed(true);
        budgetAlertRepository.save(alert);
    }

}
