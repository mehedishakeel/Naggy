const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Expo Config Plugin to register the Naggy Android Home Screen AppWidget
 * with Light/Dark theme drawables, Today/Overdue actions, Quick Add, and manual sync button.
 */
function withAndroidWidget(config) {
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const resDir = path.join(projectRoot, 'android/app/src/main/res');
      const xmlDir = path.join(resDir, 'xml');
      const layoutDir = path.join(resDir, 'layout');
      const drawableDir = path.join(resDir, 'drawable');
      const valuesDir = path.join(resDir, 'values');
      const valuesNightDir = path.join(resDir, 'values-night');
      const javaDir = path.join(projectRoot, 'android/app/src/main/java/com/naggy/app');

      for (const dir of [xmlDir, layoutDir, drawableDir, valuesDir, valuesNightDir, javaDir]) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      }

      // Light mode colors
      fs.writeFileSync(
        path.join(valuesDir, 'naggy_widget_colors.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_bg">#FFFFFF</color>
    <color name="widget_border">#DEE5EE</color>
    <color name="widget_text">#1E2530</color>
    <color name="widget_text_muted">#64748B</color>
    <color name="widget_btn_snooze_bg">#DEE5EE</color>
    <color name="widget_btn_snooze_text">#1E2530</color>
</resources>
`
      );

      // Dark mode colors
      fs.writeFileSync(
        path.join(valuesNightDir, 'naggy_widget_colors.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="widget_bg">#1D212B</color>
    <color name="widget_border">#2A3040</color>
    <color name="widget_text">#F1F5F9</color>
    <color name="widget_text_muted">#94A3B8</color>
    <color name="widget_btn_snooze_bg">#252B37</color>
    <color name="widget_btn_snooze_text">#F1F5F9</color>
</resources>
`
      );

      // Rounded XML drawables
      fs.writeFileSync(
        path.join(drawableDir, 'naggy_widget_bg.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/widget_bg" />
    <corners android:radius="20dp" />
    <stroke android:width="1dp" android:color="@color/widget_border" />
</shape>
`
      );

      fs.writeFileSync(
        path.join(drawableDir, 'naggy_widget_badge_bg.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#FF5A43" />
    <corners android:radius="999dp" />
</shape>
`
      );

      fs.writeFileSync(
        path.join(drawableDir, 'naggy_widget_btn_complete_bg.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#10B981" />
    <corners android:radius="999dp" />
</shape>
`
      );

      fs.writeFileSync(
        path.join(drawableDir, 'naggy_widget_btn_snooze_bg.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="@color/widget_btn_snooze_bg" />
    <corners android:radius="999dp" />
</shape>
`
      );

      // xml/naggy_widget_info.xml
      const widgetInfoContent = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="180dp"
    android:minHeight="110dp"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/naggy_widget_layout"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
`;
      fs.writeFileSync(path.join(xmlDir, 'naggy_widget_info.xml'), widgetInfoContent);

      // layout/naggy_widget_layout.xml
      const widgetLayoutContent = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_container"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/naggy_widget_bg"
    android:padding="14dp"
    android:orientation="vertical">

    <!-- Header: App Name, Status Pill, Refresh & Add -->
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">

        <TextView
            android:id="@+id/widget_brand"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:text="NAGGY"
            android:textStyle="bold"
            android:textColor="#FF5A43"
            android:textSize="12sp"
            android:letterSpacing="0.08" />

        <TextView
            android:id="@+id/widget_badge"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="ALL CLEAR"
            android:textStyle="bold"
            android:textColor="#FFFFFF"
            android:textSize="10sp"
            android:paddingLeft="8dp"
            android:paddingRight="8dp"
            android:paddingTop="3dp"
            android:paddingBottom="3dp"
            android:background="@drawable/naggy_widget_badge_bg" />

        <TextView
            android:id="@+id/widget_btn_refresh"
            android:layout_width="26dp"
            android:layout_height="26dp"
            android:layout_marginLeft="6dp"
            android:gravity="center"
            android:text="↻"
            android:textStyle="bold"
            android:textSize="14sp"
            android:textColor="@color/widget_btn_snooze_text"
            android:background="@drawable/naggy_widget_btn_snooze_bg" />

        <TextView
            android:id="@+id/widget_btn_add"
            android:layout_width="26dp"
            android:layout_height="26dp"
            android:layout_marginLeft="6dp"
            android:gravity="center"
            android:text="+"
            android:textStyle="bold"
            android:textSize="16sp"
            android:textColor="#FFFFFF"
            android:background="@drawable/naggy_widget_badge_bg" />
    </LinearLayout>

    <!-- Task Title -->
    <TextView
        android:id="@+id/widget_title"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="All caught up!"
        android:textStyle="bold"
        android:textColor="@color/widget_text"
        android:textSize="15sp"
        android:maxLines="2"
        android:ellipsize="end"
        android:layout_marginTop="8dp" />

    <!-- Subtitle / Meta -->
    <TextView
        android:id="@+id/widget_desc"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Tap to open your agenda"
        android:textColor="@color/widget_text_muted"
        android:textSize="12sp"
        android:layout_marginTop="3dp" />

    <!-- 1-Tap Action Buttons Row -->
    <LinearLayout
        android:id="@+id/widget_actions_row"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:layout_marginTop="10dp"
        android:gravity="center_vertical">

        <Button
            android:id="@+id/widget_btn_complete"
            android:layout_width="0dp"
            android:layout_height="34dp"
            android:layout_weight="1"
            android:text="✓ Complete"
            android:textColor="#FFFFFF"
            android:textSize="11sp"
            android:textStyle="bold"
            android:background="@drawable/naggy_widget_btn_complete_bg" />

        <Space
            android:layout_width="8dp"
            android:layout_height="match_parent" />

        <Button
            android:id="@+id/widget_btn_snooze"
            android:layout_width="0dp"
            android:layout_height="34dp"
            android:layout_weight="1"
            android:text="+15m Snooze"
            android:textColor="@color/widget_btn_snooze_text"
            android:textSize="11sp"
            android:textStyle="bold"
            android:background="@drawable/naggy_widget_btn_snooze_bg" />
    </LinearLayout>
</LinearLayout>
`;
      fs.writeFileSync(path.join(layoutDir, 'naggy_widget_layout.xml'), widgetLayoutContent);

      // java/com/naggy/app/NaggyWidgetProvider.java
      const javaContent = `package com.naggy.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class NaggyWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId, appWidgetIds);
        }
    }

    private void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId, int[] allWidgetIds) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.naggy_widget_layout);

        String taskTitle = "All caught up!";
        String taskDesc = "No pending tasks right now.";
        String badgeText = "ALL CLEAR";
        boolean showActions = false;
        String taskId = null;

        try {
            File file = new File(context.getFilesDir(), "naggy_widget_data.json");
            if (file.exists()) {
                FileInputStream fis = new FileInputStream(file);
                byte[] data = new byte[(int) file.length()];
                fis.read(data);
                fis.close();
                String content = new String(data, StandardCharsets.UTF_8);
                JSONObject json = new JSONObject(content);

                int overdueCount = json.optInt("overdueCount", 0);
                int todayCount = json.optInt("todayCount", 0);
                JSONObject topOverdue = json.optJSONObject("topOverdueTask");
                JSONObject topToday = json.optJSONObject("topTodayTask");

                if (topOverdue != null) {
                    taskId = topOverdue.optString("id");
                    taskTitle = topOverdue.optString("title", "Overdue Task");
                    String dueTime = topOverdue.optString("dueTime", "");
                    taskDesc = dueTime.isEmpty() ? "Overdue task (Nagging)" : "Due at " + dueTime + " (Nagging)";
                    badgeText = overdueCount > 1 ? overdueCount + " OVERDUE" : "OVERDUE";
                    showActions = (taskId != null && !taskId.isEmpty());
                } else if (topToday != null) {
                    taskId = topToday.optString("id");
                    taskTitle = topToday.optString("title", "Upcoming Today");
                    String dueTime = topToday.optString("dueTime", "");
                    taskDesc = dueTime.isEmpty() ? "Scheduled today" : "Scheduled today at " + dueTime;
                    badgeText = todayCount + " TODAY";
                    showActions = (taskId != null && !taskId.isEmpty());
                } else if (todayCount > 0) {
                    taskTitle = "You have " + todayCount + " task" + (todayCount > 1 ? "s" : "") + " today";
                    taskDesc = "Tap to view today's scheduled agenda";
                    badgeText = todayCount + " TODAY";
                    showActions = false;
                }
            }
        } catch (Exception e) {
            taskTitle = "Naggy Glance";
            taskDesc = "Tap to open your pending tasks";
        }

        views.setTextViewText(R.id.widget_title, taskTitle);
        views.setTextViewText(R.id.widget_desc, taskDesc);
        views.setTextViewText(R.id.widget_badge, badgeText);

        // Container click opens app home
        Intent openAppIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("naggy://"));
        openAppIntent.setPackage(context.getPackageName());
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(context, 0, openAppIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_container, openPending);

        // Quick Add button opens new task modal
        Intent addIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("naggy://task/new"));
        addIntent.setPackage(context.getPackageName());
        addIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent addPending = PendingIntent.getActivity(context, appWidgetId * 10 + 3, addIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_btn_add, addPending);

        // Manual refresh button re-reads widget JSON via broadcast immediately
        Intent refreshIntent = new Intent(context, NaggyWidgetProvider.class);
        refreshIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        refreshIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, allWidgetIds);
        PendingIntent refreshPending = PendingIntent.getBroadcast(context, appWidgetId * 10 + 4, refreshIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_btn_refresh, refreshPending);

        if (showActions && taskId != null) {
            views.setViewVisibility(R.id.widget_actions_row, View.VISIBLE);

            // Complete button deep link
            Intent completeIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("naggy://widget-action?action=complete&taskId=" + Uri.encode(taskId)));
            completeIntent.setPackage(context.getPackageName());
            completeIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent completePending = PendingIntent.getActivity(context, appWidgetId * 10 + 1, completeIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_btn_complete, completePending);

            // Snooze button deep link
            Intent snoozeIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("naggy://widget-action?action=snooze&taskId=" + Uri.encode(taskId)));
            snoozeIntent.setPackage(context.getPackageName());
            snoozeIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent snoozePending = PendingIntent.getActivity(context, appWidgetId * 10 + 2, snoozeIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_btn_snooze, snoozePending);
        } else {
            views.setViewVisibility(R.id.widget_actions_row, View.GONE);
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
`;
      fs.writeFileSync(path.join(javaDir, 'NaggyWidgetProvider.java'), javaContent);

      return modConfig;
    },
  ]);

  // 2. Register the AppWidgetProvider receiver in AndroidManifest.xml
  return withAndroidManifest(config, (modConfig) => {
    const mainApplication = modConfig.modResults.manifest.application?.[0];
    if (!mainApplication) return modConfig;

    if (!mainApplication.receiver) {
      mainApplication.receiver = [];
    }

    const hasReceiver = mainApplication.receiver.some(
      (r) => r.$?.['android:name'] === '.NaggyWidgetProvider'
    );

    if (!hasReceiver) {
      mainApplication.receiver.push({
        $: {
          'android:name': '.NaggyWidgetProvider',
          'android:exported': 'true',
          'android:label': 'Naggy Quick Glance',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.appwidget.action.APPWIDGET_UPDATE',
                },
              },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/naggy_widget_info',
            },
          },
        ],
      });
    }

    return modConfig;
  });
}

module.exports = withAndroidWidget;
